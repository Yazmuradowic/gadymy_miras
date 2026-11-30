const myEnw={};
const path = require('path');
require('dotenv').config({ processEnv: myEnw, path: path.resolve(__dirname, '.env'), override: true  });
const mysql = require('mysql2');
const { hashPassword, isHashed } = require('./password');
const connection = mysql.createConnection({
  host: myEnw.DB_HOST,
  user: myEnw.DB_USER,
  password: myEnw.DB_PASSWORD,
  database: myEnw.DB_NAME
});

// ---------- Hyzmatlar → Hotel Booking: şäherler, oteller we otel suratlary ----------
// Tablisalar başlanyşda döredilýär. Ilkinji gezek döredilende öň saýtda (public/js/hotel-booking.js
// içinde) gaty ýazylan şäherler we oteller bazasyna geçirilýär – soň olary admin panel dolandyrýar.
const HOTEL_BOOKING_SEED = [
  {
    name: 'Ashgabat',
    hotels: [
      { name: 'Yyldyz Hotel', stars: 5, note: 'City centre, panoramic views' },
      { name: 'Sofitel Ashgabat Oguzkent', stars: 5, note: 'Business & leisure' },
      { name: 'Grand Turkmen', stars: 4, note: 'Central location' },
      { name: 'Ak Altyn', stars: 4, note: 'Near the main avenue' }
    ]
  },
  {
    name: 'Awaza',
    hotels: [
      { name: 'Hazar Hotel', stars: 5, note: 'Seafront resort on the Caspian' },
      { name: 'Yelken Hotel', stars: 5, note: 'Beachfront, yacht club' },
      { name: 'Kuwwat Hotel', stars: 4, note: 'Resort zone, private beach' }
    ]
  },
  {
    name: 'Mary',
    hotels: [
      { name: 'Margiana Hotel', stars: 4, note: 'City centre, near Merv' },
      { name: 'Mary Hotel', stars: 4, note: 'Comfortable city hotel' },
      { name: 'Sanjar Hotel', stars: 3, note: 'Good value' }
    ]
  },
  {
    name: 'Türkmenabat',
    hotels: [
      { name: 'Lebap Hotel', stars: 4, note: 'City centre' },
      { name: 'Jeyhun Hotel', stars: 3, note: 'Near the Amu Darya' }
    ]
  }
];

function runQuery(sql, params) {
  return new Promise((resolve, reject) => {
    connection.query(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });
}

async function migrateHotelBooking() {
  // "hotels" tablisasy ýok bolsa – bu ilkinji gurnama (şäherleri admin hemmesini pozan bolsa, täzeden goşulmaýar)
  const firstSetup = (await runQuery("SHOW TABLES LIKE 'hotels'")).length === 0;

  // InnoDB: şäher pozulanda onuň otelleri, otel pozulanda suratlary hem bazadan awtomatik pozulýar
  await runQuery(`CREATE TABLE IF NOT EXISTS hotel_cities (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uq_hotel_cities_name (name)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

  await runQuery(`CREATE TABLE IF NOT EXISTS hotels (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    city_id INT UNSIGNED NOT NULL,
    name VARCHAR(150) NOT NULL,
    stars TINYINT UNSIGNED NULL DEFAULT NULL,
    note VARCHAR(255) NOT NULL DEFAULT '',
    sort_order INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uq_hotels_city_name (city_id, name),
    CONSTRAINT fk_hotels_city FOREIGN KEY (city_id) REFERENCES hotel_cities (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

  await runQuery(`CREATE TABLE IF NOT EXISTS hotel_photos (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    hotel_id INT UNSIGNED NOT NULL,
    photo_url VARCHAR(500) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_hotel_photos_hotel (hotel_id, sort_order),
    CONSTRAINT fk_hotel_photos_hotel FOREIGN KEY (hotel_id) REFERENCES hotels (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

  if (!firstSetup) return;
  const [{ total }] = await runQuery('SELECT COUNT(*) AS total FROM hotel_cities');
  if (Number(total) > 0) return;

  for (const [i, city] of HOTEL_BOOKING_SEED.entries()) {
    const result = await runQuery('INSERT INTO hotel_cities (name, sort_order) VALUES (?, ?)', [city.name, i + 1]);
    const rows = city.hotels.map((h, j) => [result.insertId, h.name, h.stars, h.note, j + 1]);
    await runQuery('INSERT INTO hotels (city_id, name, stars, note, sort_order) VALUES ?', [rows]);
  }
  console.log(`Hotel Booking: ${HOTEL_BOOKING_SEED.length} şäher we olaryň otelleri bazasyna geçirildi.`);
}

// Export a "ready" promise so the server can wait
// until the DB connection + lightweight migration is done.
const baseMigrations = new Promise((resolve, reject) => {
  connection.connect((err) => {
    if (err) {
      console.error('Ошибка подключения к базе данных: ' + err.stack);
      return reject(err);
    }
    console.log('Подключено к базе данных с ID ' + connection.threadId);

    connection.query(
      'ALTER TABLE tours ADD COLUMN tour_group_label VARCHAR(255) DEFAULT NULL',
      (alterErr) => {
        if (alterErr && alterErr.code !== 'ER_DUP_FIELDNAME') {
          console.error('tours.tour_group_label migration:', alterErr.message);
          return reject(alterErr);
        }

        // parol sütünini uzaltmak (öňki varchar(25) hash üçin gysga)
        connection.query(
          'ALTER TABLE admin MODIFY COLUMN parol VARCHAR(255) NOT NULL',
          (widenErr) => {
            if (widenErr) {
              console.error('admin.parol widen migration:', widenErr.message);
              return reject(widenErr);
            }

            // açyk tekst parollary hash edip goýmak (yzygiderli howpsuzlyk üçin)
            connection.query('SELECT id, parol FROM admin', (selErr, rows) => {
              if (selErr) {
                console.error('admin password migration select:', selErr.message);
                return reject(selErr);
              }

              const plaintextRows = (rows || []).filter((row) => !isHashed(row.parol));
              if (!plaintextRows.length) {
                return resolve();
              }

              let remaining = plaintextRows.length;
              let migrationFailed = false;
              plaintextRows.forEach((row) => {
                const hashed = hashPassword(row.parol);
                connection.query(
                  'UPDATE admin SET parol = ? WHERE id = ?',
                  [hashed, row.id],
                  (updErr) => {
                    if (updErr && !migrationFailed) {
                      migrationFailed = true;
                      console.error('admin password migration update:', updErr.message);
                      return reject(updErr);
                    }
                    remaining -= 1;
                    if (remaining === 0 && !migrationFailed) {
                      console.log(`Admin parollary hash edildi (${plaintextRows.length}).`);
                      resolve();
                    }
                  }
                );
              });
            });
          }
        );
      }
    );
  });
});

// Hotel Booking tablisalary döredilmese-de saýtyň galan bölegi işlemeli: ýalňyşlyk diňe loga ýazylýar.
connection.ready = baseMigrations.then(() =>
  migrateHotelBooking().catch((err) => {
    console.error('Hotel Booking tablisalaryny döredip bolmady:', err.message);
  })
);

module.exports = connection;