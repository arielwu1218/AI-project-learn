-- School Demo Database
-- 适合作业演示“自然语言查询 + 查询结果导出”

DROP DATABASE IF EXISTS school_demo_db;
CREATE DATABASE school_demo_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE school_demo_db;

CREATE TABLE classes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    grade_level VARCHAR(20) NOT NULL COMMENT '年级',
    class_name VARCHAR(50) NOT NULL COMMENT '班级名称',
    head_teacher VARCHAR(50) NOT NULL COMMENT '班主任',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) COMMENT '班级表';

CREATE TABLE students (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_no VARCHAR(30) NOT NULL UNIQUE COMMENT '学号',
    student_name VARCHAR(50) NOT NULL COMMENT '学生姓名',
    gender VARCHAR(10) NOT NULL COMMENT '性别',
    class_id INT NOT NULL COMMENT '所属班级',
    admission_year INT NOT NULL COMMENT '入学年份',
    status VARCHAR(20) NOT NULL DEFAULT 'active' COMMENT '状态',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_students_class FOREIGN KEY (class_id) REFERENCES classes(id),
    INDEX idx_student_name (student_name),
    INDEX idx_class_id (class_id)
) COMMENT '学生信息表';

CREATE TABLE courses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    course_code VARCHAR(30) NOT NULL UNIQUE COMMENT '课程编码',
    course_name VARCHAR(50) NOT NULL COMMENT '课程名称',
    teacher_name VARCHAR(50) NOT NULL COMMENT '授课教师',
    classroom VARCHAR(50) NOT NULL COMMENT '教室',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) COMMENT '课程表';

CREATE TABLE class_schedule (
    id INT AUTO_INCREMENT PRIMARY KEY,
    class_id INT NOT NULL COMMENT '班级ID',
    course_id INT NOT NULL COMMENT '课程ID',
    schedule_date DATE NOT NULL COMMENT '上课日期',
    period_no INT NOT NULL COMMENT '节次',
    start_time TIME NOT NULL COMMENT '开始时间',
    end_time TIME NOT NULL COMMENT '结束时间',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_schedule_class FOREIGN KEY (class_id) REFERENCES classes(id),
    CONSTRAINT fk_schedule_course FOREIGN KEY (course_id) REFERENCES courses(id),
    INDEX idx_schedule_date (schedule_date),
    INDEX idx_schedule_class (class_id),
    UNIQUE KEY uniq_class_course_period (class_id, schedule_date, period_no)
) COMMENT '班级排课表';

CREATE TABLE attendance_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL COMMENT '学生ID',
    schedule_id INT NOT NULL COMMENT '排课ID',
    attendance_status VARCHAR(20) NOT NULL COMMENT '出勤状态',
    remark VARCHAR(100) COMMENT '备注',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_attendance_student FOREIGN KEY (student_id) REFERENCES students(id),
    CONSTRAINT fk_attendance_schedule FOREIGN KEY (schedule_id) REFERENCES class_schedule(id),
    INDEX idx_attendance_student (student_id),
    INDEX idx_attendance_schedule (schedule_id),
    UNIQUE KEY uniq_student_schedule (student_id, schedule_id)
) COMMENT '学生上课记录表';

INSERT INTO classes (grade_level, class_name, head_teacher) VALUES
('三年级', '三年二班', '刘老师'),
('三年级', '三年一班', '周老师');

INSERT INTO students (student_no, student_name, gender, class_id, admission_year, status) VALUES
('S2023001', '张三', '男', 1, 2023, 'active'),
('S2023002', '李四', '男', 1, 2023, 'active'),
('S2023003', '王小雨', '女', 1, 2023, 'active'),
('S2023004', '赵晨曦', '女', 2, 2023, 'active'),
('S2023005', '孙浩然', '男', 2, 2023, 'active');

INSERT INTO courses (course_code, course_name, teacher_name, classroom) VALUES
('CHN001', '语文', '陈老师', '教学楼A201'),
('MTH001', '数学', '黄老师', '教学楼A201'),
('ENG001', '英语', '吴老师', '教学楼A201'),
('SCI001', '科学', '孙老师', '实验楼B102'),
('PE001', '体育', '林老师', '操场');

INSERT INTO class_schedule (class_id, course_id, schedule_date, period_no, start_time, end_time) VALUES
(1, 1, CURRENT_DATE - INTERVAL 1 DAY, 1, '08:00:00', '08:45:00'),
(1, 2, CURRENT_DATE - INTERVAL 1 DAY, 2, '09:00:00', '09:45:00'),
(1, 3, CURRENT_DATE - INTERVAL 1 DAY, 3, '10:00:00', '10:45:00'),
(1, 5, CURRENT_DATE - INTERVAL 1 DAY, 4, '14:00:00', '14:45:00'),
(1, 4, CURRENT_DATE, 1, '08:00:00', '08:45:00'),
(1, 2, CURRENT_DATE, 2, '09:00:00', '09:45:00'),
(2, 1, CURRENT_DATE - INTERVAL 1 DAY, 1, '08:00:00', '08:45:00'),
(2, 4, CURRENT_DATE - INTERVAL 1 DAY, 2, '09:00:00', '09:45:00');

INSERT INTO attendance_records (student_id, schedule_id, attendance_status, remark) VALUES
(1, 1, 'present', NULL),
(1, 2, 'present', NULL),
(1, 3, 'present', NULL),
(1, 4, 'present', NULL),
(1, 5, 'present', NULL),
(1, 6, 'present', NULL),

(2, 1, 'present', NULL),
(2, 2, 'late', '早读结束后到班'),
(2, 3, 'present', NULL),
(2, 4, 'absent', '请假参加比赛'),
(2, 5, 'present', NULL),
(2, 6, 'present', NULL),

(3, 1, 'present', NULL),
(3, 2, 'present', NULL),
(3, 3, 'present', NULL),
(3, 4, 'present', NULL),
(3, 5, 'present', NULL),
(3, 6, 'late', '校车延误'),

(4, 7, 'present', NULL),
(4, 8, 'present', NULL),
(5, 7, 'absent', '病假'),
(5, 8, 'present', NULL);

-- 推荐演示查询 1：张三昨天上了哪些课程
-- SELECT
--     s.student_name,
--     c.course_name,
--     cs.schedule_date,
--     cs.period_no,
--     cs.start_time,
--     cs.end_time,
--     c.teacher_name,
--     ar.attendance_status
-- FROM attendance_records ar
-- JOIN students s ON ar.student_id = s.id
-- JOIN class_schedule cs ON ar.schedule_id = cs.id
-- JOIN courses c ON cs.course_id = c.id
-- WHERE s.student_name = '张三'
--   AND cs.schedule_date = CURRENT_DATE - INTERVAL 1 DAY
-- ORDER BY cs.period_no;

-- 推荐演示查询 2：三年二班昨天上了哪些课
-- SELECT
--     cl.class_name,
--     cs.schedule_date,
--     cs.period_no,
--     c.course_name,
--     c.teacher_name,
--     c.classroom
-- FROM class_schedule cs
-- JOIN classes cl ON cs.class_id = cl.id
-- JOIN courses c ON cs.course_id = c.id
-- WHERE cl.class_name = '三年二班'
--   AND cs.schedule_date = CURRENT_DATE - INTERVAL 1 DAY
-- ORDER BY cs.period_no;

-- 推荐演示查询 3：昨天缺勤的学生有哪些
-- SELECT
--     s.student_name,
--     cl.class_name,
--     c.course_name,
--     cs.schedule_date,
--     ar.attendance_status,
--     ar.remark
-- FROM attendance_records ar
-- JOIN students s ON ar.student_id = s.id
-- JOIN class_schedule cs ON ar.schedule_id = cs.id
-- JOIN classes cl ON s.class_id = cl.id
-- JOIN courses c ON cs.course_id = c.id
-- WHERE cs.schedule_date = CURRENT_DATE - INTERVAL 1 DAY
--   AND ar.attendance_status = 'absent'
-- ORDER BY cl.class_name, s.student_name;
