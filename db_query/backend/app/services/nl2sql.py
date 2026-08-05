"""Natural Language to SQL conversion service using OpenAI."""

from openai import AsyncOpenAI
from app.config import settings
from app.models.database import DatabaseType
import logging

logger = logging.getLogger(__name__)


class NaturalLanguageToSQLService:
    """Service for converting natural language queries to SQL using OpenAI."""

    def __init__(self):
        """Initialize OpenAI client."""
        client_kwargs = {"api_key": settings.openai_api_key}
        if settings.openai_base_url:
            client_kwargs["base_url"] = settings.openai_base_url

        self.client = AsyncOpenAI(**client_kwargs)
        self.model = settings.openai_model_name

    def _build_prompt(
        self, user_prompt: str, metadata: dict, db_type: DatabaseType = DatabaseType.POSTGRESQL
    ) -> list[dict[str, str]]:
        """Build the prompt for OpenAI with database metadata context.

        Args:
            user_prompt: Natural language query from user
            metadata: Database schema metadata dictionary
            db_type: Database type (PostgreSQL or MySQL)

        Returns:
            List of messages for OpenAI chat completion
        """
        # Build schema context
        schema_context = []
        for table in metadata.get("tables", []):
            columns_info = []
            for col in table.get("columns", []):
                col_desc = f"  - {col['name']} ({col['dataType']})"
                if col.get("primaryKey"):
                    col_desc += " PRIMARY KEY"
                if not col.get("nullable", True):
                    col_desc += " NOT NULL"
                if col.get("unique"):
                    col_desc += " UNIQUE"
                columns_info.append(col_desc)

            row_count = table.get("rowCount", "unknown")
            table_info = f"Table: {table['schemaName']}.{table['name']} ({row_count} rows)\n"
            table_info += "\n".join(columns_info)
            schema_context.append(table_info)

        for view in metadata.get("views", []):
            columns_info = [f"  - {col['name']} ({col['dataType']})" for col in view.get("columns", [])]
            view_info = f"View: {view['schemaName']}.{view['name']}\n"
            view_info += "\n".join(columns_info)
            schema_context.append(view_info)

        schema_text = "\n\n".join(schema_context)
        relationships = metadata.get("relationships", [])
        relationship_text = self._format_relationships(relationships)

        # Build database-specific rules
        if db_type == DatabaseType.MYSQL:
            db_name = "MySQL"
            syntax_rules = """3. Use backticks for identifiers (e.g., `table_name`, `column_name`)
4. Return valid MySQL syntax
5. Use MySQL LIMIT syntax (LIMIT n)
6. Be aware of MySQL-specific features like AUTO_INCREMENT"""
        else:
            db_name = "PostgreSQL"
            syntax_rules = """3. Use proper schema qualification (schema.table)
4. Return valid PostgreSQL syntax
5. Use double quotes for identifiers if needed"""

        system_message = f"""You are an expert SQL query generator for {db_name} databases.

Database Schema:
{schema_text}

Table Relationships:
{relationship_text}

Rules:
1. Generate ONLY SELECT queries (no INSERT/UPDATE/DELETE/DROP)
2. Always include LIMIT clause (max 1000 rows)
{syntax_rules}
7. Handle both English and Chinese natural language
8. Be concise - return just the SQL query
9. When selecting a column from a table alias, you MUST include the corresponding table in FROM or JOIN
10. Prefer using the relationship definitions above when building JOIN conditions
11. Do not reference columns or tables that are not present in the schema
12. For student/course/schedule queries, double check whether courses should be joined through class_schedule.course_id = courses.id

Output format:
Return ONLY the SQL query, nothing else. No explanations, no markdown, just the SQL."""

        return [
            {"role": "system", "content": system_message},
            {"role": "user", "content": user_prompt},
        ]

    def _format_relationships(self, relationships: list[dict]) -> str:
        """Format foreign-key relationships for prompt context."""
        if not relationships:
            return "No explicit foreign-key relationships were found. Infer joins carefully from column names."

        formatted = []
        for relation in relationships:
            formatted.append(
                f"- {relation['fromSchema']}.{relation['fromTable']}.{relation['fromColumn']} -> "
                f"{relation['toSchema']}.{relation['toTable']}.{relation['toColumn']}"
            )
        return "\n".join(formatted)

    async def _request_sql(self, messages: list[dict[str, str]]) -> str:
        """Call the LLM and normalize SQL output."""
        response = await self.client.chat.completions.create(
            model=self.model,
            messages=messages,
            temperature=0.1,
            max_tokens=500,
        )

        generated_sql = response.choices[0].message.content.strip()

        if generated_sql.startswith("```sql"):
            generated_sql = generated_sql.replace("```sql", "").replace("```", "").strip()
        elif generated_sql.startswith("```"):
            generated_sql = generated_sql.replace("```", "").strip()

        return generated_sql

    async def generate_sql(
        self, user_prompt: str, metadata: dict, db_type: DatabaseType = DatabaseType.POSTGRESQL
    ) -> dict[str, str]:
        """Convert natural language to SQL query.

        Args:
            user_prompt: Natural language query
            metadata: Database schema metadata dictionary
            db_type: Database type (PostgreSQL or MySQL)

        Returns:
            Dict with 'sql' and 'explanation' keys

        Raises:
            Exception: If OpenAI API call fails
        """
        try:
            messages = self._build_prompt(user_prompt, metadata, db_type)
            generated_sql = await self._request_sql(messages)

            # Generate explanation
            explanation = f"Generated SQL from: {user_prompt}"

            logger.info(f"Generated SQL for prompt: {user_prompt[:50]}...")

            return {"sql": generated_sql, "explanation": explanation}

        except Exception as e:
            logger.error(f"Failed to generate SQL: {str(e)}")
            raise Exception(f"Failed to generate SQL: {str(e)}")

    async def repair_sql(
        self,
        user_prompt: str,
        failed_sql: str,
        error_message: str,
        metadata: dict,
        db_type: DatabaseType = DatabaseType.POSTGRESQL,
    ) -> dict[str, str]:
        """Repair generated SQL based on execution error feedback."""
        try:
            base_messages = self._build_prompt(user_prompt, metadata, db_type)
            repair_instruction = (
                "The previous SQL failed during execution. "
                "Fix the SQL using the schema and relationship information. "
                "Keep the same business intent, but correct missing joins, invalid aliases, "
                "wrong column names, invalid table references, and SQL syntax problems such as "
                "unmatched backticks, quotes, parentheses, or broken IN clauses. "
                "Return only the corrected SQL."
            )
            repair_messages = [
                base_messages[0],
                {
                    "role": "user",
                    "content": (
                        f"{repair_instruction}\n\n"
                        f"Original user request:\n{user_prompt}\n\n"
                        f"Failed SQL:\n{failed_sql}\n\n"
                        f"Execution error:\n{error_message}"
                    ),
                },
            ]
            repaired_sql = await self._request_sql(repair_messages)
            explanation = f"Repaired SQL after execution error: {error_message}"

            logger.info("Repaired SQL for prompt: %s", user_prompt[:50])
            return {"sql": repaired_sql, "explanation": explanation}
        except Exception as e:
            logger.error(f"Failed to repair SQL: {str(e)}")
            raise Exception(f"Failed to repair SQL: {str(e)}")


# Global instance
nl2sql_service = NaturalLanguageToSQLService()
