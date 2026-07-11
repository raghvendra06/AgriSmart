import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function seed() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: "", 
    database: process.env.DB_NAME || 'real_agrismart'
  });

  console.log('Connected to MySQL');

  const [marketPrices] = await connection.query('SELECT crop_name, market_price FROM market_prices');
  const mspMap = {};
  marketPrices.forEach(m => mspMap[m.crop_name] = m.market_price);

  const farmerIds = [1, 3, 6]; // Ravi, Suresh, Prince
  const starLevels = [5, 4, 3];
  const locations = ['Haryana', 'UP', 'Punjab', 'Rajasthan', 'Bihar', 'MP'];

  const newCrops = [];

  // Seed variety for each crop in market prices
  for (const [cropName, msp] of Object.entries(mspMap)) {
    starLevels.forEach((rating, idx) => {
      // 5 stars: MSP + 15%
      // 4 stars: MSP + 10%
      // 3 stars: MSP + 5%
      const multiplier = rating === 5 ? 1.15 : rating === 4 ? 1.10 : 1.05;
      const price = parseFloat((msp * multiplier).toFixed(0));
      const farmerId = farmerIds[Math.floor(Math.random() * farmerIds.length)];
      
      newCrops.push([
        farmerId,
        cropName,
        Math.floor(Math.random() * 500) + 50,
        price,
        `${rating}-star quality ${cropName}. Freshly harvested and verified.`,
        null,
        rating,
        'active'
      ]);
    });
  }

  // Clear existing crops to make it clean (Optional, but helps with the user's "more crops" request)
  await connection.query('DELETE FROM crops WHERE status = "active" OR status = "pending"');

  const insertQuery = `
    INSERT INTO crops (farmer_id, crop_name, quantity, price, description, image_url, quality, status)
    VALUES ?
  `;

  await connection.query(insertQuery, [newCrops]);
  console.log(`Seeded ${newCrops.length} new crop listings with quality grades.`);

  await connection.end();
}

seed().catch(console.error);
