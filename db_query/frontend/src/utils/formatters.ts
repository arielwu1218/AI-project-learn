export const COLUMN_MAP: Record<string, string> = {
  student_name: '学生姓名',
  student_no: '学号',
  course_name: '课程名称',
  schedule_date: '上课日期',
  period_no: '节次',
  attendance_status: '考勤状态',
  remark: '备注',
  class_name: '班级',
  grade: '年级',
  teacher_name: '任课教师',
  id: '编号'
};

export const VALUE_MAP: Record<string, string> = {
  present: '正常出勤',
  absent: '缺勤',
  late: '迟到',
  leave: '请假'
};

export const formatDateToChinese = (val: any) => {
  if (typeof val === 'string') {
    // Matches YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      const [y, m, d] = val.split('-');
      return `${y}年${m}月${d}日`;
    }
    // Matches YYYY-MM-DD HH:mm:ss or similar ISO formats
    const dateObj = new Date(val);
    if (!isNaN(dateObj.getTime()) && val.includes('-')) {
      const y = dateObj.getFullYear();
      const m = String(dateObj.getMonth() + 1).padStart(2, '0');
      const d = String(dateObj.getDate()).padStart(2, '0');
      const h = String(dateObj.getHours()).padStart(2, '0');
      const min = String(dateObj.getMinutes()).padStart(2, '0');
      const s = String(dateObj.getSeconds()).padStart(2, '0');
      if (val.includes(':')) {
        return `${y}年${m}月${d}日 ${h}:${min}:${s}`;
      }
      return `${y}年${m}月${d}日`;
    }
  }
  return val;
};

export const formatCellValue = (columnName: string, value: any) => {
  if (value === null || value === undefined) return '-';
  
  if (columnName === 'attendance_status' && VALUE_MAP[String(value)]) {
    return VALUE_MAP[String(value)];
  }
  
  if (columnName.includes('date') || columnName.includes('time') || columnName.includes('_at')) {
    return formatDateToChinese(value);
  }
  
  return value;
};

export const getLocalizedColumnName = (columnName: string) =>
  COLUMN_MAP[columnName] || columnName;

export const getLocalizedRow = (row: Record<string, any>) =>
  Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      getLocalizedColumnName(key),
      formatCellValue(key, value),
    ])
  );
