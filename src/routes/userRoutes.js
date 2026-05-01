const express = require('express');
const { all, get, exec } = require('../database');
const { authenticateToken, requireAdmin } = require('../auth');

const router = express.Router();
router.use(authenticateToken);

// GET /api/users - list all users (admin only)
router.get('/', requireAdmin, (req, res) => {
  const users = all(`
    SELECT u.id, u.name, u.email, u.role, u.created_at,
      (SELECT COUNT(*) FROM project_members WHERE user_id = u.id) as project_count,
      (SELECT COUNT(*) FROM tasks WHERE assignee_id = u.id AND status != 'done') as open_tasks
    FROM users u
    ORDER BY u.created_at DESC
  `);
  res.json(users);
});

// GET /api/users/search?q= - search users to add to project
router.get('/search', (req, res) => {
  const { q } = req.query;
  if (!q || q.length < 2) return res.json([]);

  const users = all(`
    SELECT id, name, email, role FROM users
    WHERE (name LIKE ? OR email LIKE ?)
    LIMIT 10
  `, [`%${q}%`, `%${q}%`]);
  res.json(users);
});

// PUT /api/users/:id/role - change user role (admin only)
router.put('/:id/role', requireAdmin, (req, res) => {
  const { role } = req.body;
  if (!['admin', 'member'].includes(role)) {
    return res.status(400).json({ error: 'Role must be admin or member' });
  }

  const user = get('SELECT id FROM users WHERE id = ?', [req.params.id]);
  if (!user) return res.status(404).json({ error: 'User not found' });

  exec('UPDATE users SET role = ? WHERE id = ?', [role, req.params.id]);
  const updated = get('SELECT id, name, email, role FROM users WHERE id = ?', [req.params.id]);
  res.json(updated);
});

module.exports = router;
