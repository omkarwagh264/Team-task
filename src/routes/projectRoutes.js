const express = require('express');
const { body, validationResult } = require('express-validator');
const { run, all, get, exec } = require('../database');
const { authenticateToken } = require('../auth');

const router = express.Router();
router.use(authenticateToken);

// Helper: check if user is project admin or site admin
function isProjectAdmin(projectId, userId, userRole) {
  if (userRole === 'admin') return true;
  const member = get(
    'SELECT role FROM project_members WHERE project_id = ? AND user_id = ?',
    [projectId, userId]
  );
  return member && member.role === 'admin';
}

// Helper: check if user is project member
function isProjectMember(projectId, userId, userRole) {
  if (userRole === 'admin') return true;
  const member = get(
    'SELECT id FROM project_members WHERE project_id = ? AND user_id = ?',
    [projectId, userId]
  );
  return !!member;
}

// GET /api/projects - list projects user belongs to
router.get('/', (req, res) => {
  let projects;
  if (req.user.role === 'admin') {
    projects = all(`
      SELECT p.*, u.name as owner_name,
        (SELECT COUNT(*) FROM project_members WHERE project_id = p.id) as member_count,
        (SELECT COUNT(*) FROM tasks WHERE project_id = p.id) as task_count
      FROM projects p
      JOIN users u ON p.owner_id = u.id
      ORDER BY p.created_at DESC
    `);
  } else {
    projects = all(`
      SELECT p.*, u.name as owner_name, pm.role as my_role,
        (SELECT COUNT(*) FROM project_members WHERE project_id = p.id) as member_count,
        (SELECT COUNT(*) FROM tasks WHERE project_id = p.id) as task_count
      FROM projects p
      JOIN users u ON p.owner_id = u.id
      JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = ?
      ORDER BY p.created_at DESC
    `, [req.user.id]);
  }
  res.json(projects);
});

// POST /api/projects
router.post('/', [
  body('name').trim().notEmpty().withMessage('Project name is required'),
  body('description').optional().trim(),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { name, description = '' } = req.body;

  try {
    const projectId = run(
      'INSERT INTO projects (name, description, owner_id) VALUES (?, ?, ?)',
      [name, description, req.user.id]
    );

    // Add creator as admin of the project
    run(
      'INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)',
      [projectId, req.user.id, 'admin']
    );

    const project = get('SELECT * FROM projects WHERE id = ?', [projectId]);
    res.status(201).json(project);
  } catch (err) {
    console.error('Create project error:', err);
    res.status(500).json({ error: 'Failed to create project' });
  }
});

// GET /api/projects/:id
router.get('/:id', (req, res) => {
  const project = get(`
    SELECT p.*, u.name as owner_name
    FROM projects p
    JOIN users u ON p.owner_id = u.id
    WHERE p.id = ?
  `, [req.params.id]);

  if (!project) return res.status(404).json({ error: 'Project not found' });
  if (!isProjectMember(project.id, req.user.id, req.user.role)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const members = all(`
    SELECT u.id, u.name, u.email, pm.role, pm.joined_at
    FROM project_members pm
    JOIN users u ON u.id = pm.user_id
    WHERE pm.project_id = ?
  `, [project.id]);

  res.json({ ...project, members });
});

// PUT /api/projects/:id
router.put('/:id', [
  body('name').optional().trim().notEmpty(),
  body('description').optional().trim(),
  body('status').optional().isIn(['active', 'completed', 'archived']),
], (req, res) => {
  const project = get('SELECT * FROM projects WHERE id = ?', [req.params.id]);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  if (!isProjectAdmin(project.id, req.user.id, req.user.role)) {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const { name = project.name, description = project.description, status = project.status } = req.body;
  exec(
    'UPDATE projects SET name = ?, description = ?, status = ? WHERE id = ?',
    [name, description, status, project.id]
  );

  const updated = get('SELECT * FROM projects WHERE id = ?', [project.id]);
  res.json(updated);
});

// DELETE /api/projects/:id
router.delete('/:id', (req, res) => {
  const project = get('SELECT * FROM projects WHERE id = ?', [req.params.id]);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  if (!isProjectAdmin(project.id, req.user.id, req.user.role)) {
    return res.status(403).json({ error: 'Admin access required' });
  }

  exec('DELETE FROM tasks WHERE project_id = ?', [project.id]);
  exec('DELETE FROM project_members WHERE project_id = ?', [project.id]);
  exec('DELETE FROM projects WHERE id = ?', [project.id]);
  res.json({ message: 'Project deleted' });
});

// POST /api/projects/:id/members - add member
router.post('/:id/members', [
  body('email').isEmail().normalizeEmail(),
  body('role').optional().isIn(['admin', 'member']),
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const project = get('SELECT * FROM projects WHERE id = ?', [req.params.id]);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  if (!isProjectAdmin(project.id, req.user.id, req.user.role)) {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const { email, role = 'member' } = req.body;
  const user = get('SELECT id, name, email FROM users WHERE email = ?', [email]);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const existing = get('SELECT id FROM project_members WHERE project_id = ? AND user_id = ?', [project.id, user.id]);
  if (existing) return res.status(409).json({ error: 'User already in project' });

  run('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)', [project.id, user.id, role]);
  res.status(201).json({ message: 'Member added', user });
});

// DELETE /api/projects/:id/members/:userId
router.delete('/:id/members/:userId', (req, res) => {
  const project = get('SELECT * FROM projects WHERE id = ?', [req.params.id]);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  if (!isProjectAdmin(project.id, req.user.id, req.user.role)) {
    return res.status(403).json({ error: 'Admin access required' });
  }

  exec('DELETE FROM project_members WHERE project_id = ? AND user_id = ?', [project.id, req.params.userId]);
  res.json({ message: 'Member removed' });
});

module.exports = router;
