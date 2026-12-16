const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');

const rootDirectory = path.resolve(__dirname, '..');
const outputDirectory = path.join(rootDirectory, '.');

async function minifyContent() {
  const { minify } = await import('minify');
  const output = await minify(path.join(rootDirectory, 'content.js'));

  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, 'content.min.js'), output);
  console.log('Created dist/content.min.js');
}

minifyContent().catch((error) => {
  console.error('Failed to minify content.js:', error);
  process.exitCode = 1;
});
