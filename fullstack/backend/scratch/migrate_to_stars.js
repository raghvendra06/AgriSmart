import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function migrate() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: "", 
    database: process.env.DB_NAME || 'real_agrismart'
  });

  console.log('Connected to MySQL');

  try {
    // 1. Change column type from ENUM to VARCHAR temporarily to avoid cast errors
    await connection.query('ALTER TABLE crops MODIFY COLUMN quality VARCHAR(50)');
    
    // 2. Map existing data
    await connection.query("UPDATE crops SET quality = '5' WHERE quality = 'Grade A'");
    await connection.query("UPDATE crops SET quality = '4' WHERE quality = 'Grade B'");
    await connection.query("UPDATE crops SET quality = '3' WHERE quality = 'Grade C'");
    await connection.query("UPDATE crops SET quality = '5' WHERE quality IS NULL OR quality = ''");

    // 3. Final type change to INT
    await connection.query('ALTER TABLE crops MODIFY COLUMN quality INT DEFAULT 5');
    
    console.log('Quality column migrated to INT stars successfully');
  } catch (err) {
    console.error('Migration error:', err);
  }

  await connection.end();
}

migrate().catch(console.error);
