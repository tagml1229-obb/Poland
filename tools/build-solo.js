// 혼자 테스트용 단일 HTML 파일 생성: node tools/build-solo.js [출력경로]
const fs = require('fs'), path = require('path');
const pub = path.join(__dirname, '..', 'public');
const read = (f) => fs.readFileSync(path.join(pub, f), 'utf8');
const out = process.argv[2] || path.join(__dirname, '..', 'dist', 'solo.html');
let html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => `<meta name="claude:search" content="2인 협동 보드게임 '폴란드 침공을 막아라'의 혼자 테스트판. 1933~1939년 달력에 영국과 미국의 사건 카드를 배치하고 월별로 공개하며 독일의 파시즘 지지도와 군부 충성도를 낮춘다. 종이 질감의 보드게임 화면.">\n<style>\n${read('style.css')}\n</style>`)
  .replace('<script src="engine.js"></script>', () => `<script>window.POLAND_SOLO_ONLY = true;</script>\n<script>\n${read('engine.js')}\n</script>`)
  .replace('<script src="client.js"></script>', () => `<script>\n${read('client.js')}\n</script>`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log('wrote', out, html.length, 'bytes');
