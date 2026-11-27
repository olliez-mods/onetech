// Loads .env.<site> (ONETECH_SITE, default "ohol"). Real environment variables win over the file.
const fs = require('fs');
const path = require('path');

const site = process.env.ONETECH_SITE || 'ohol';
const file = path.join(__dirname, `.env.${site}`);

if (fs.existsSync(file)) {
  require('dotenv').config({ path: file, quiet: true });
} else {
  console.warn(`No ${path.basename(file)} found, using environment variables only`);
}
