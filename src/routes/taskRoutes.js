const express = require('express');
const { body, validationResult } = require('express-validator');
const { run, all, get, exec } = require('../database');
const { authenticateToken } = require('../auth');

const router = express.Router();
router.use(authenticateToken);

function isMember(projectId, userId, userRole) {
  if (userRole === 'admin') return true;
  const m = get('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?', [projectId, userId]);
  return !!m;
}

function isProjectAdmin(projectId, userId, userRole) {
  if (userRole === 'admin') return true;
  const m = get('SELECT role FROM project_members WHERE project_id = ? AND user_id = ?', [projectId, userId]);
  return m && m.role === 'admin';
}

// GET /api/tasks?project_id=&status=&assignee_id=
router.get('/', (req, res) => {
  const { project_id, status, assignee_id, priority } = req.query;

  if (!project_id) return res.status(400).json({ error: 'project_id required' });
  if (!isMember(project_id, req.user.id, req.user.role)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  let sql = `
    SELECT t.*,
      u1.name as assignee_name,
      u2.name as creator_name,
      p.name as project_name
    FROM tasks t
    LEFT JOIN users u1 ON t.assignee_id = u1.id
    LEFT JOIN users u2 ON t.created_by = u2.id
    LEFT JOIN projects p ON t.project_id = p.id
    WHERE t.project_id = ?
  `;
  const params = [project_id];

  if (status) { sql += ' AND t.status = ?'; params.push(status); }
  if (assignee_id) { sql += ' AND t.assignee_id = ?'; params.push(assignee_id); }
  if (priority) { sql += ' AND t.priority = ?'; params.push(priority); }

  sql += ' ORDER BY t.created_at DESC';
  const tasks = all(sql, params);
  res.json(tasks);
});

// GET /api/tasks/my - current user's tasks across all projects
router.get('/my', (req, res) => {
  const tasks = all(`
    SELECT t.*,
      u.name as assignee_name,
      u2.name as creator_name,
      p.name as project_name
    FROM tasks t
    LEFT JOIN users u ON t.assignee_id = u.id
    LEFT JOIN users u2 ON t.created_by = u2.id
    LEFT JOIN projects p ON t.project_id = p.id
    WHERE t.assignee_id = ?
    ORDER BY t.due_date ASC, t.created_at DESC
  `, [req.user.id]);
  res.json(tasks);
});

// GET /api/tasks/dashboard - dashboard stats
router.get('/dashboard', (req, res) => {
  let projectIds;
  if (req.user.role === 'admin') {
    projectIds = all('SELECT id FROM projects').map(p => p.id);
  } else {
    projectIds = all('SELECT project_id as id FROM project_members WHERE user_id = ?', [req.user.id]).map(p => p.id);
  }

  if (projectIds.length === 0) {
    return res.json({ total: 0, todo: 0, in_progress: 0, done: 0, overdue: 0, my_tasks: 0, recent_tasks: [] });
  }

  const placeholders = projectIds.map(() => '?').join(',');
  const today = new Date().toISOString().split('T')[0];

  const stats = get(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status='todo' THEN 1 ELSE 0 END) as todo,
      SUM(CASE WHEN status='in_progress' THEN 1 ELSE 0 END) as in_progress,
      SUM(CASE WHEN status='done' THEN 1 ELSE 0 END) as done,
      SUM(CASE WHEN due_date < ? AND status != 'done' THEN 1 ELSE 0 END) as overdue
    FROM tasks WHERE project_id IN (${placeholders})
  `, [today, ...projectIds]);

  const myTasks = get(`
    SELECT COUNT(*) as count FROM tasks
    WHERE assignee_id = ? AND project_id IN (${placeholders}) AND status != 'done'
  `, [req.user.id, ...projectIds]);

  const recentTasks = all(`
    SELECT t.*, u.name as assignee_name, p.name as project_name
    FROM tasks t
    LEFT JOIN users u ON t.assignee_id = u.id
    LEFT JOIN projects p ON t.project_id = p.id
    WHERE t.project_id IN (${placeholders})
    ORDER BY t.updated_at DESC LIMIT 8
  `, projectIds);

  res.json({ ...stats, my_tasks: myTasks?.count || 0, recent_tasks: recentTasks });
});

// GET /api/tasks/:id
router.get('/:id', (req, res) => {
  const task = get(`
    SELECT t.*,
      u1.name as assignee_name, u1.email as assignee_email,
      u2.name as creator_name,
      p.name as project_name
    FROM tasks t
    LEFT JOIN users u1 ON t.assignee_id = u1.id
    LEFT JOIN users u2 ON t.created_by = u2.id
    LEFT JOIN projects p ON t.project_id = p.id
    WHERE t.id = ?
  `, [req.params.id]);

  if (!task) return res.status(404).json({ error: 'Task not found' });
  if (!isMember(task.project_id, req.user.id, req.user.role)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const comments = all(`
    SELECT c.*, u.name as user_name
    FROM comments c JOIN users u ON c.user_id = u.id
    WHERE c.task_id = ?
    ORDER BY c.created_at ASC
  `, [task.id]);

  res.json({ ...task, comments });
});

// POST /api/tasks
router.post('/', [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('project_id').isInt().withMessage('Valid project_id required'),
  body('status').optional().isIn(['todo', 'in_progress', 'done']),
  body('priority').optional().isIn(['low', 'medium', 'high']),
  body('due_date').optional().isISO8601().toDate(),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { title, description = '', project_id, assignee_id = null, status = 'todo', priority = 'medium', due_date = null } = req.body;

  if (!isMember(project_id, req.user.id, req.user.role)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  if (assignee_id) {
    const assigneeMember = get('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?', [project_id, assignee_id]);
    const isAdmin = req.user.role === 'admin';
    if (!assigneeMember && !isAdmin) {
      return res.status(400).json({ error: 'Assignee must be a project member' });
    }
  }

  try {
    const dueDateStr = due_date ? new Date(due_date).toISOString().split('T')[0] : null;
    const taskId = run(
      `INSERT INTO tasks (title, description, project_id, assignee_id, created_by, status, priority, due_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [title, description, project_id, assignee_id, req.user.id, status, priority, dueDateStr]
    );

    const task = get(`
      SELECT t.*, u.name as assignee_name, u2.name as creator_name
      FROM tasks t
      LEFT JOIN users u ON t.assignee_id = u.id
      LEFT JOIN users u2 ON t.created_by = u2.id
      WHERE t.id = ?
    `, [taskId]);

    res.status(201).json(task);
  } catch (err) {
    console.error('Create task error:', err);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

// PUT /api/tasks/:id
router.put('/:id', [
  body('title').optional().trim().notEmpty(),
  body('status').optional().isIn(['todo', 'in_progress', 'done']),
  body('priority').optional().isIn(['low', 'medium', 'high']),
], (req, res) => {
  const task = get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  if (!isMember(task.project_id, req.user.id, req.user.role)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const canEdit = isProjectAdmin(task.project_id, req.user.id, req.user.role) ||
    task.created_by === req.user.id || task.assignee_id === req.user.id;
  if (!canEdit) return res.status(403).json({ error: 'Cannot edit this task' });

  const {
    title = task.title,
    description = task.description,
    status = task.status,
    priority = task.priority,
    assignee_id = task.assignee_id,
    due_date = task.due_date,
  } = req.body;

  const dueDateStr = due_date ? new Date(due_date).toISOString().split('T')[0] : null;

  exec(
    `UPDATE tasks SET title=?, description=?, status=?, priority=?, assignee_id=?, due_date=?, updated_at=datetime('now') WHERE id=?`,
    [title, description, status, priority, assignee_id, dueDateStr, task.id]
  );

  const updated = get(`
    SELECT t.*, u.name as assignee_name, u2.name as creator_name
    FROM tasks t
    LEFT JOIN users u ON t.assignee_id = u.id
    LEFT JOIN users u2 ON t.created_by = u2.id
    WHERE t.id = ?
  `, [task.id]);

  res.json(updated);
});

// DELETE /api/tasks/:id
router.delete('/:id', (req, res) => {
  const task = get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const canDelete = isProjectAdmin(task.project_id, req.user.id, req.user.role) ||
    task.created_by === req.user.id;
  if (!canDelete) return res.status(403).json({ error: 'Cannot delete this task' });

  exec('DELETE FROM comments WHERE task_id = ?', [task.id]);
  exec('DELETE FROM tasks WHERE id = ?', [task.id]);
  res.json({ message: 'Task deleted' });
});

// POST /api/tasks/:id/comments
router.post('/:id/comments', [
  body('content').trim().notEmpty().withMessage('Comment content required'),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const task = get('SELECT * FROM tasks WHERE id = ?', [req.params.id]);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  if (!isMember(task.project_id, req.user.id, req.user.role)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const commentId = run(
    'INSERT INTO comments (task_id, user_id, content) VALUES (?, ?, ?)',
    [task.id, req.user.id, req.body.content]
  );

  const comment = get(`
    SELECT c.*, u.name as user_name
    FROM comments c JOIN users u ON c.user_id = u.id
    WHERE c.id = ?
  `, [commentId]);

  res.status(201).json(comment);
});

module.exports = router;
