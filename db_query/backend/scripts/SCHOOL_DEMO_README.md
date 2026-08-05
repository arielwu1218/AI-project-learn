# SCHOOL_DEMO_README

## 1. 说明

这个示例库用于演示本次作业里的完整链路：

- 自然语言提问
- 生成 SQL
- 执行查询
- 导出 CSV / JSON

对应脚本：

- `backend/scripts/create_school_demo_db.sql`

数据库名称：

- `school_demo_db`

## 2. 表结构

本示例库包含 5 张表：

- `classes`：班级表
- `students`：学生信息表
- `courses`：课程表
- `class_schedule`：班级排课表
- `attendance_records`：学生上课记录表

## 3. 创建方式

在 MySQL 中执行：

```sql
SOURCE backend/scripts/create_school_demo_db.sql;
```

或者：

```bash
mysql -u root -p < backend/scripts/create_school_demo_db.sql
```

## 4. 适合演示的自然语言问题

推荐直接在系统里输入下面这些问题：

1. `张三昨天上了哪些课程？`
2. `三年二班昨天上了哪些课？`
3. `昨天缺勤的学生有哪些？`
4. `李四昨天哪些课迟到了？`

## 5. 推荐演示流程

1. 在数据库查询工具中添加 `school_demo_db` 连接
2. 刷新元数据
3. 输入自然语言问题，例如：`张三昨天上了哪些课程？`
4. 生成 SQL 并执行
5. 点击：
   - `EXPORT CSV`
   - 或 `EXECUTE + JSON`
6. 展示导出的文件结果

## 6. 为什么这个示例更适合作业

相比通用示例库，学校场景更容易让老师快速理解：

- 问题语义直观
- 表关系清晰
- 查询结果容易核验
- 很适合展示“问一句话 -> 出结果 -> 导出文件”的完整过程
