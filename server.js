const express = require('express');
const mysql = require('mysql2/promise');
const session = require('express-session');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
    secret: process.env.SESSION_SECRET || 'your-secret-key',
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false }
}));

const dbConfig = {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT, 10) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '123456',
    database: process.env.DB_NAME || 'PROJECT_DB',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
};

let pool;

async function initializeDatabase() {
    console.log('🔍 Attempting to connect to MySQL with config:', {
        host: dbConfig.host,
        port: dbConfig.port,
        user: dbConfig.user,
        database: dbConfig.database
    });

    try {
        pool = mysql.createPool(dbConfig);
        const [rows] = await pool.query('SELECT 1 + 1 AS result');
        console.log('✅ Successfully connected to MySQL database. Test result:', rows[0].result);
    } catch (error) {
        console.error('❌ Failed to connect to MySQL database:', error);
        process.exit(1);
    }
}

function ensureAuthenticated(req, res, next) {
    if (req.session.user) {
        return next();
    }
    res.redirect('/login');
}

function ensureRole(role) {
    return (req, res, next) => {
        if (req.session.user && req.session.user.role === role) {
            return next();
        }
        res.redirect('/');
    };
}

// Login page
app.get('/login', (req, res) => {
    res.render('login', { error: null });
});

// Handle login
app.post('/login', async (req, res) => {
    const { username, password, role } = req.body;
    
    try {
        const [users] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
        
        if (users.length === 0) {
            return res.render('login', { error: '用户名或密码错误' });
        }
        
        const user = users[0];
        
        if (user.password !== password) {
            return res.render('login', { error: '用户名或密码错误' });
        }
        
        if (user.role !== role) {
            return res.render('login', { error: '角色不匹配' });
        }
        
        req.session.user = {
            id: user.id,
            username: user.username,
            role: user.role
        };
        
        if (role === 'admin') {
            res.redirect('/admin');
        } else if (role === 'student') {
            res.redirect('/student');
        } else {
            res.redirect('/teacher');
        }
    } catch (error) {
        console.error('Login error:', error);
        res.render('login', { error: '登录失败，请稍后再试' });
    }
});

// Logout
app.get('/logout', (req, res) => {
    req.session.destroy(() => {
        res.redirect('/login');
    });
});

// Home route
app.get('/', ensureAuthenticated, (req, res) => {
    if (req.session.user.role === 'admin') {
        res.redirect('/admin');
    } else if (req.session.user.role === 'student') {
        res.redirect('/student');
    } else {
        res.redirect('/teacher');
    }
});

// Add ADMIN (attaches to current user)
app.post('/add-admin', ensureAuthenticated, ensureRole('admin'), async (req, res) => {
    const { name, gender, age, phone } = req.body;
    
    try {
        const userId = req.session.user.id;
        const [existingAdmin] = await pool.query('SELECT * FROM administrators WHERE user_id = ?', [userId]);
        
        if (existingAdmin.length > 0) {
            await pool.query('UPDATE administrators SET name = ?, gender = ?, age = ?, phone = ? WHERE user_id = ?', [name, gender, age, phone, userId]);
        } else {
            await pool.query('INSERT INTO administrators (user_id, name, gender, age, phone) VALUES (?, ?, ?, ?, ?)', [userId, name, gender, age, phone]);
        }
        
        res.redirect('/admin?success=管理员保存成功');
    } catch (error) {
        console.error('Error adding admin:', error);
        res.redirect('/admin?error=保存失败');
    }
});

// ✅ UPDATE ADMIN
app.post('/update-admin', ensureAuthenticated, ensureRole('admin'), async (req, res) => {
    const { id, name, gender, age, phone } = req.body;
    
    try {
        await pool.query(
            'UPDATE administrators SET name = ?, gender = ?, age = ?, phone = ? WHERE id = ?',
            [name, gender, age, phone, id]
        );
        res.json({ success: true, message: '管理员信息更新成功！' });
    } catch (error) {
        console.error('Error updating administrator:', error);
        res.json({ success: false, message: '更新管理员信息失败' });
    }
});

// ✅ DELETE ADMIN
app.post('/delete-admin', ensureAuthenticated, ensureRole('admin'), async (req, res) => {
    const { id } = req.body;
    
    try {
        await pool.query('DELETE FROM administrators WHERE id = ?', [id]);
        res.json({ success: true, message: '管理员删除成功！' });
    } catch (error) {
        console.error('Error deleting administrator:', error);
        res.json({ success: false, message: '删除管理员失败' });
    }
});

// ✅ ADD STUDENT — with duplicate check
app.post('/add-student', ensureAuthenticated, ensureRole('admin'), async (req, res) => {
    const { name, gender, age, phone, student_id, department_id } = req.body;

    // Validate input
    if (!name || !gender || !age || !phone || !student_id || !department_id) {
        return res.redirect('/admin?error=所有字段都是必填的');
    }

    try {
        // 🔍 Check if student_id (username) already exists
        const [existingUser] = await pool.query(
            'SELECT id FROM users WHERE username = ?',
            [student_id]
        );

        if (existingUser.length > 0) {
            return res.redirect('/admin?error=学号已存在，请使用新学号');
        }

        // Create new user
        const [userResult] = await pool.query(
            'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
            [student_id, '123456', 'student']  // Default password
        );
        const newUserId = userResult.insertId;

        // Create student record
        await pool.query(
            'INSERT INTO students (user_id, name, gender, age, phone, student_id, department_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [newUserId, name, gender, age, phone, student_id, department_id]
        );

        res.redirect('/admin?success=学生添加成功！');
    } catch (error) {
        console.error('添加学生失败:', error);
        res.redirect('/admin?error=系统错误：' + (error.message || '未知错误'));
    }
});

// ✅ UPDATE STUDENT
app.post('/update-student', ensureAuthenticated, ensureRole('admin'), async (req, res) => {
    const { id, name, gender, age, phone, student_id, total_credits, department_id } = req.body;
    
    try {
        await pool.query(
            'UPDATE students SET name = ?, gender = ?, age = ?, phone = ?, student_id = ?, total_credits = ?, department_id = ? WHERE id = ?',
            [name, gender, age, phone, student_id, total_credits, department_id, id]
        );
        res.json({ success: true, message: '学生信息更新成功！' });
    } catch (error) {
        console.error('Update student error:', error);
        res.json({ success: false, message: '更新学生信息失败' });
    }
});

// ✅ DELETE STUDENT
app.post('/delete-student', ensureAuthenticated, ensureRole('admin'), async (req, res) => {
    const { id } = req.body;
    
    try {
        await pool.query('DELETE FROM students WHERE id = ?', [id]);
        res.json({ success: true, message: '学生删除成功！' });
    } catch (error) {
        console.error('Delete student error:', error);
        res.json({ success: false, message: '删除学生失败' });
    }
});

// ✅ ADD TEACHER — creates NEW user + teacher (UTF-8 safe)
app.post('/add-teacher', ensureAuthenticated, ensureRole('admin'), async (req, res) => {
    const { name, gender, age, phone, username, title, department_id } = req.body;

    if (!name || !gender || !age || !username || !department_id) {
        return res.redirect('/admin?error=姓名、用户名、性别、年龄和专业为必填项');
    }

    try {
        const [userResult] = await pool.query(
            'INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
            [username, '123456', 'teacher']
        );
        const newUserId = userResult.insertId;

        await pool.query(
            'INSERT INTO teachers (user_id, name, gender, age, phone, title, department_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [newUserId, name, gender, age, phone || null, title || null, department_id]
        );

        res.redirect('/admin?success=教师添加成功！');
    } catch (error) {
        console.error('Add teacher error:', error);
        res.redirect('/admin?error=添加失败：' + (error.message || '未知错误'));
    }
});

// ✅ UPDATE TEACHER
app.post('/update-teacher', ensureAuthenticated, ensureRole('admin'), async (req, res) => {
    const { id, name, gender, age, phone, title, department_id } = req.body;
    try {
        await pool.query(
            'UPDATE teachers SET name = ?, gender = ?, age = ?, phone = ?, title = ?, department_id = ? WHERE id = ?',
            [name, gender, age, phone || null, title || null, department_id, id]
        );
        res.json({ success: true, message: '教师信息更新成功！' });
    } catch (error) {
        console.error('Update teacher error:', error);
        res.json({ success: false, message: '更新失败' });
    }
});

// ✅ DELETE TEACHER
app.post('/delete-teacher', ensureAuthenticated, ensureRole('admin'), async (req, res) => {
    const { id } = req.body;
    try {
        await pool.query('DELETE FROM teachers WHERE id = ?', [id]);
        res.json({ success: true, message: '教师删除成功！' });
    } catch (error) {
        console.error('Delete teacher error:', error);
        res.json({ success: false, message: '删除失败' });
    }
});

// 🔥 SELECT COURSE (with TIME CONFLICT DETECTION)
app.post('/select-course', ensureAuthenticated, ensureRole('student'), async (req, res) => {
    const { courseId } = req.body;
    
    try {
        const [student] = await pool.query('SELECT id FROM students WHERE user_id = ?', [req.session.user.id]);
        if (student.length === 0) {
            return res.json({ success: false, message: '学生记录不存在' });
        }
        const studentId = student[0].id;

        const [course] = await pool.query('SELECT * FROM courses WHERE id = ? AND is_open = true', [courseId]);
        if (course.length === 0) {
            return res.json({ success: false, message: '课程已关闭或不存在' });
        }

        const [existing] = await pool.query('SELECT * FROM course_selections WHERE student_id = ? AND course_id = ?', [studentId, courseId]);
        if (existing.length > 0) {
            return res.json({ success: false, message: '您已选过该课程' });
        }

        const [selectedCourses] = await pool.query(`
            SELECT c.schedule 
            FROM course_selections cs 
            JOIN courses c ON cs.course_id = c.id 
            WHERE cs.student_id = ?
        `, [studentId]);

        const newSchedule = course[0].schedule;
        const hasConflict = selectedCourses.some(c => c.schedule === newSchedule);
        
        if (hasConflict) {
            return res.json({ success: false, message: '时间冲突！您已选择同一时段的其他课程' });
        }

        await pool.query('INSERT INTO course_selections (student_id, course_id) VALUES (?, ?)', [studentId, courseId]);
        await pool.query('UPDATE courses SET current_enrollment = current_enrollment + 1 WHERE id = ?', [courseId]);
        
        res.json({ success: true, message: '选课成功！' });
    } catch (error) {
        console.error('Select course error:', error);
        res.json({ success: false, message: '选课失败，请重试' });
    }
});

// DESELECT COURSE
app.post('/deselect-course', ensureAuthenticated, ensureRole('student'), async (req, res) => {
    const { courseId } = req.body;
    
    try {
        const [student] = await pool.query('SELECT id FROM students WHERE user_id = ?', [req.session.user.id]);
        const studentId = student[0].id;

        await pool.query('DELETE FROM course_selections WHERE student_id = ? AND course_id = ?', [studentId, courseId]);
        await pool.query('UPDATE courses SET current_enrollment = current_enrollment - 1 WHERE id = ?', [courseId]);
        
        res.json({ success: true, message: '退课成功！' });
    } catch (error) {
        console.error('Deselect course error:', error);
        res.json({ success: false, message: '退课失败' });
    }
});

// 🔄 TOGGLE COURSE OPEN/CLOSE STATUS
app.post('/toggle-course', ensureAuthenticated, ensureRole('teacher'), async (req, res) => {
    const { courseId } = req.body;
    
    try {
        const [course] = await pool.query(
            `SELECT c.id 
             FROM courses c 
             WHERE c.id = ? AND c.teacher_id = (
                 SELECT id FROM teachers WHERE user_id = ?
             )`,
            [courseId, req.session.user.id]
        );

        if (course.length === 0) {
            return res.json({ success: false, message: '课程不存在或无权操作' });
        }

        const [current] = await pool.query('SELECT is_open FROM courses WHERE id = ?', [courseId]);
        const newStatus = !current[0].is_open;

        await pool.query('UPDATE courses SET is_open = ? WHERE id = ?', [newStatus, courseId]);

        res.json({ 
            success: true, 
            message: `课程已${newStatus ? '开放' : '关闭'}`, 
            is_open: newStatus 
        });
    } catch (error) {
        console.error('Toggle course error:', error);
        res.json({ success: false, message: '操作失败，请重试' });
    }
});

// 🧑‍🏫 TEACHER DASHBOARD
app.get('/teacher', ensureAuthenticated, ensureRole('teacher'), async (req, res) => {
    try {
        const [teacher] = await pool.query(`
            SELECT t.*, d.name as department_name 
            FROM teachers t 
            JOIN departments d ON t.department_id = d.id
            WHERE t.user_id = ?
        `, [req.session.user.id]);

        const [courses] = await pool.query(`
            SELECT c.*, d.name as department_name, c.current_enrollment
            FROM courses c
            JOIN departments d ON c.department_id = d.id
            WHERE c.teacher_id = ?
        `, [teacher[0].id]);

        res.render('teacher-dashboard', { 
            user: req.session.user, 
            teacher: teacher[0], 
            courses: courses || [] 
        });
    } catch (error) {
        console.error('Teacher dashboard error:', error);
        res.render('teacher-dashboard', { user: req.session.user, error: '加载失败' });
    }
});

// Admin dashboard
app.get('/admin', ensureAuthenticated, ensureRole('admin'), async (req, res) => {
    try {
        const [admins] = await pool.query('SELECT a.*, u.username FROM administrators a JOIN users u ON a.user_id = u.id');
        const [colleges] = await pool.query('SELECT * FROM colleges');
        const [departments] = await pool.query('SELECT * FROM departments');
        const [teachers] = await pool.query('SELECT t.*, u.username, d.name as department_name FROM teachers t LEFT JOIN users u ON t.user_id = u.id LEFT JOIN departments d ON t.department_id = d.id');
        const [students] = await pool.query('SELECT s.*, u.username, d.name as department_name FROM students s LEFT JOIN users u ON s.user_id = u.id LEFT JOIN departments d ON s.department_id = d.id');
        const [courses] = await pool.query('SELECT c.*, COALESCE(t.name, "未分配") as teacher_name, COALESCE(d.name, "未分配") as department_name FROM courses c LEFT JOIN teachers t ON c.teacher_id = t.id LEFT JOIN departments d ON c.department_id = d.id');
        const [selections] = await pool.query('SELECT cs.*, s.name as student_name, c.name as course_name FROM course_selections cs JOIN students s ON cs.student_id = s.id JOIN courses c ON cs.course_id = c.id');

        res.render('admin-dashboard', {
            user: req.session.user,
            admins: admins || [],
            colleges: colleges || [],
            departments: departments || [],
            teachers: teachers || [],
            students: students || [],
            courses: courses || [],
            selections: selections || [],
            success: req.query.success || null,
            error: req.query.error || null
        });
    } catch (error) {
        console.error('Admin dashboard error:', error);
        res.render('admin-dashboard', {
            user: req.session.user,
            admins: [],
            colleges: [],
            departments: [],
            teachers: [],
            students: [],
            courses: [],
            selections: [],
            error: '加载失败: ' + error.message
        });
    }
});

// Student dashboard
app.get('/student', ensureAuthenticated, ensureRole('student'), async (req, res) => {
    try {
        const [student] = await pool.query('SELECT s.*, u.username, d.name as department_name FROM students s JOIN users u ON s.user_id = u.id JOIN departments d ON s.department_id = d.id WHERE s.user_id = ?', [req.session.user.id]);
        const [courses] = await pool.query('SELECT c.*, COALESCE(t.name, "未分配") as teacher_name, COALESCE(d.name, "未分配") as department_name FROM courses c LEFT JOIN teachers t ON c.teacher_id = t.id LEFT JOIN departments d ON c.department_id = d.id');
        const [selectedCourses] = await pool.query('SELECT cs.*, c.name as course_name, c.description, c.credits, c.schedule, c.location FROM course_selections cs JOIN courses c ON cs.course_id = c.id WHERE cs.student_id = ?', [student[0].id]);

        res.render('student-dashboard', {
            user: req.session.user,
            student: student[0],
            courses,
            selectedCourses
        });
    } catch (error) {
        console.error('Student dashboard error:', error);
        res.render('student-dashboard', { user: req.session.user, error: '加载数据失败' });
    }
});

// Personal info page
app.get('/personal-info', ensureAuthenticated, async (req, res) => {
    try {
        let userData = {};
        if (req.session.user.role === 'admin') {
            const [admin] = await pool.query('SELECT a.*, u.username FROM administrators a JOIN users u ON a.user_id = u.id WHERE a.user_id = ?', [req.session.user.id]);
            userData = admin[0];
        } else if (req.session.user.role === 'student') {
            const [student] = await pool.query('SELECT s.*, u.username, d.name as department_name FROM students s JOIN users u ON s.user_id = u.id JOIN departments d ON s.department_id = d.id WHERE s.user_id = ?', [req.session.user.id]);
            userData = student[0];
        } else if (req.session.user.role === 'teacher') {
            const [teacher] = await pool.query('SELECT t.*, u.username, d.name as department_name FROM teachers t JOIN users u ON t.user_id = u.id JOIN departments d ON t.department_id = d.id WHERE t.user_id = ?', [req.session.user.id]);
            userData = teacher[0];
        }
        res.render('personal-info', { user: req.session.user, userData });
    } catch (error) {
        console.error('Personal info error:', error);
        res.render('personal-info', { user: req.session.user, error: '加载个人信息失败' });
    }
});

// Update personal info
app.post('/update-personal-info', ensureAuthenticated, async (req, res) => {
    const { name, gender, age, phone, title, department_id, student_id, total_credits } = req.body;
    try {
        if (req.session.user.role === 'admin') {
            await pool.query('UPDATE administrators SET name = ?, gender = ?, age = ?, phone = ? WHERE user_id = ?', [name, gender, age, phone, req.session.user.id]);
        } else if (req.session.user.role === 'student') {
            await pool.query('UPDATE students SET name = ?, gender = ?, age = ?, phone = ?, student_id = ?, total_credits = ?, department_id = ? WHERE user_id = ?', [name, gender, age, phone, student_id, total_credits, department_id, req.session.user.id]);
        } else if (req.session.user.role === 'teacher') {
            await pool.query('UPDATE teachers SET name = ?, gender = ?, age = ?, phone = ?, title = ?, department_id = ? WHERE user_id = ?', [name, gender, age, phone, title, department_id, req.session.user.id]);
        }
        res.redirect('/personal-info');
    } catch (error) {
        console.error('Update personal info error:', error);
        res.render('personal-info', { user: req.session.user, error: '更新信息失败' });
    }
});

// Start server
initializeDatabase().then(() => {
    app.listen(PORT, () => {
        console.log(`🚀 Server running on http://localhost:${PORT}`);
    });
});