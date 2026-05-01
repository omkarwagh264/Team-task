/**
 * Seed script - creates demo accounts
 * Run: node src/seed.js
 */

const bcrypt = require('bcryptjs');
const { getDb, run, get } = require('./database');

async function seed() {
  await getDb();
  console.log('🌱 Seeding database...');

  // Create admin user
  const adminExists = get('SELECT id FROM users WHERE email = ?', ['admin@test.com']);
  if (!adminExists) {
    const hash = await bcrypt.hash('123456', 10);
    const adminId = run(
      'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
      ['Admin User', 'admin@test.com', hash, 'admin']
    );

    const memberId1 = run(
      'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
      ['Alice Johnson', 'member@test.com', await bcrypt.hash('123456', 10), 'member']
    );
    const memberId2 = run(
      'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
      ['Bob Smith', 'bob@test.com', await bcrypt.hash('123456', 10), 'member']
    );

    // Create demo project
    const projId = run(
      'INSERT INTO projects (name, description, owner_id) VALUES (?, ?, ?)',
      ['Website Redesign', 'Complete overhaul of the company website with modern UI/UX', adminId]
    );
    run('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)', [projId, adminId, 'admin']);
    run('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)', [projId, memberId1, 'member']);
    run('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)', [projId, memberId2, 'member']);

    // Create sample tasks
    const today = new Date();
    const past = new Date(today); past.setDate(past.getDate() - 3);
    const future = new Date(today); future.setDate(future.getDate() + 7);

    run(`INSERT INTO tasks (title, description, project_id, assignee_id, created_by, status, priority, due_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ['Design new homepage mockups', 'Create wireframes and high-fidelity designs for the new homepage', projId, memberId1, adminId, 'done', 'high', past.toISOString().split('T')[0]]);

    run(`INSERT INTO tasks (title, description, project_id, assignee_id, created_by, status, priority, due_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ['Set up CI/CD pipeline', 'Configure GitHub Actions for automated testing and deployment', projId, memberId2, adminId, 'in_progress', 'high', future.toISOString().split('T')[0]]);

    run(`INSERT INTO tasks (title, description, project_id, assignee_id, created_by, status, priority, due_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ['Write API documentation', 'Document all REST API endpoints using OpenAPI spec', projId, memberId1, adminId, 'todo', 'medium', future.toISOString().split('T')[0]]);

    run(`INSERT INTO tasks (title, description, project_id, assignee_id, created_by, status, priority, due_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ['Fix mobile navigation bug', 'Hamburger menu not closing on iOS Safari', projId, memberId2, adminId, 'todo', 'high', past.toISOString().split('T')[0]]);

    run(`INSERT INTO tasks (title, description, project_id, assignee_id, created_by, status, priority, due_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ['Performance audit', 'Run Lighthouse audits and optimize Core Web Vitals', projId, null, adminId, 'todo', 'low', future.toISOString().split('T')[0]]);

    // Second project
    const proj2Id = run(
      'INSERT INTO projects (name, description, owner_id) VALUES (?, ?, ?)',
      ['Mobile App v2', 'React Native app with offline-first architecture', adminId]
    );
    run('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)', [proj2Id, adminId, 'admin']);
    run('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)', [proj2Id, memberId1, 'member']);

    run(`INSERT INTO tasks (title, description, project_id, assignee_id, created_by, status, priority, due_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ['Set up React Native project', 'Initialize Expo project with TypeScript config', proj2Id, memberId1, adminId, 'done', 'high', past.toISOString().split('T')[0]]);

    run(`INSERT INTO tasks (title, description, project_id, assignee_id, created_by, status, priority, due_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ['Build authentication screens', 'Login, signup, and forgot password screens', proj2Id, memberId1, adminId, 'in_progress', 'high', future.toISOString().split('T')[0]]);

    console.log('✅ Seeded successfully!');
    console.log('   Admin:  admin@test.com / 123456');
    console.log('   Member: member@test.com / 123456');
    console.log('   Member: bob@test.com / 123456');
  } else {
    console.log('ℹ️  Already seeded, skipping.');
  }

  process.exit(0);
}

seed().catch(e => { console.error(e); process.exit(1); });
