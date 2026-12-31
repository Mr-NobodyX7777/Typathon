// Exit code 0 if this Node.js version can run the game.
const [a, b] = process.versions.node.split('.').map(Number);
process.exit((a === 20 && b >= 19) || (a === 22 && b >= 12) || a > 22 ? 0 : 1);
