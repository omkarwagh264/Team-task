const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const { getDb, run, get } = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '..', 'public')));

async function seedIfEmpty() {
  const userCount = get('SELECT COUNT(*) as count FROM users');
  if (userCount && userCount.count > 0) return;

  console.log('Seeding demo data...');
  const hash6 = await bcrypt.hash('123456', 10);

  const adminId = run('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
    ['Admin User', 'admin@test.com', hash6, 'admin']);
  const m1Id = run('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
    ['Alice Johnson', 'member@test.com', hash6, 'member']);
  const m2Id = run('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
    ['Bob Smith', 'bob@test.com', hash6, 'member']);

  const today = new Date();
  const past = d => { const x=new Date(today); x.setDate(x.getDate()-d); return x.toISOString().split('T')[0]; };
  const future = d => { const x=new Date(today); x.setDate(x.getDate()+d); return x.toISOString().split('T')[0]; };

  const p1 = run('INSERT INTO projects (name, description, owner_id) VALUES (?, ?, ?)',
    ['Website Redesign', 'Complete overhaul of the company website with modern UI/UX', adminId]);
  run('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)', [p1, adminId, 'admin']);
  run('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)', [p1, m1Id, 'member']);
  run('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)', [p1, m2Id, 'member']);

  const t = (title,desc,pid,asgn,status,priority,due) =>
    run('INSERT INTO tasks (title,description,project_id,assignee_id,created_by,status,priority,due_date) VALUES (?,?,?,?,?,?,?,?)',
      [title,desc,pid,asgn,adminId,status,priority,due]);

  t('Design new homepage mockups','Create wireframes and high-fidelity designs',p1,m1Id,'done','high',past(3));
  t('Set up CI/CD pipeline','Configure GitHub Actions for automated testing',p1,m2Id,'in_progress','high',future(7));
  t('Write API documentation','Document all REST endpoints with OpenAPI spec',p1,m1Id,'todo','medium',future(10));
  t('Fix mobile navigation bug','Hamburger menu not closing on iOS Safari',p1,m2Id,'todo','high',past(1));
  t('Performance audit','Run Lighthouse and optimize Core Web Vitals',p1,null,'todo','low',future(14));

  const p2 = run('INSERT INTO projects (name, description, owner_id) VALUES (?, ?, ?)',
    ['Mobile App v2', 'React Native app with offline-first architecture', adminId]);
  run('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)', [p2, adminId, 'admin']);
  run('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)', [p2, m1Id, 'member']);

  t('Initialize React Native project','Set up Expo with TypeScript and linting',p2,m1Id,'done','high',past(5));
  t('Build authentication screens','Login, signup, forgot password flows',p2,m1Id,'in_progress','high',future(5));
  t('Design system tokens','Define colors, typography, spacing for design system',p2,null,'todo','medium',future(12));

  console.log('Demo data seeded: admin@test.com / member@test.com / bob@test.com (all: 123456)');
}

async function startServer() {
  await getDb();
  console.log('Database initialized');
  await seedIfEmpty();

  app.use('/api/auth', require('./routes/authRoutes'));
  app.use('/api/projects', require('./routes/projectRoutes'));
  app.use('/api/tasks', require('./routes/taskRoutes'));
  app.use('/api/users', require('./routes/userRoutes'));

  app.get('/api/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));
  app.get('*', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TaskFlow running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(console.error);
