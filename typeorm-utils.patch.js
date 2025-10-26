// Patch for @nestjs/typeorm crypto issue
const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'node_modules/@nestjs/typeorm/dist/common/typeorm.utils.js');

try {
  let content = fs.readFileSync(filePath, 'utf8');
  
  // Add crypto require at the top
  if (!content.includes("require('crypto')")) {
    content = "const crypto = require('crypto');\n" + content;
    fs.writeFileSync(filePath, content);
    console.log('Successfully patched typeorm.utils.js');
  }
} catch (error) {
  console.error('Error patching file:', error);
}