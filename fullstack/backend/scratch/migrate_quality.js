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
    // Check if column exists first to avoid syntax issues with newer keywords
    const [columns] = await connection.query('SHOW COLUMNS FROM crops LIKE "quality"');
    
    if (columns.length === 0) {
      const alterTableQuery = `
        ALTER TABLE crops 
        ADD COLUMN quality ENUM('Grade A', 'Grade B', 'Grade C') DEFAULT 'Grade A' 
        AFTER image_url;
      `;
      await connection.query(alterTableQuery);
      console.log('Quality column added successfully');
    } else {
      console.log('Quality column already exists');
    }
  } catch (err) {
    console.error('Migration error:', err);
  }

  await connection.end();
}

migrate().catch(console.error);
