import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectImageSize,
  detectImageType,
  isPlaceholderImageUrl,
  isSafeRemoteUrl,
  parseBingImageHtml,
} from '../src/services/image-search.service.js';

test('解析 Bing 图片结果中的 murl、purl 和标题', () => {
  const html = `
    <a class="iusc" m="{&quot;murl&quot;:&quot;https://img.example.com/hello.jpg&quot;,&quot;purl&quot;:&quot;https://example.com/page&quot;,&quot;t&quot;:&quot;你好手语&quot;}"></a>
    <a class="iusc" m="{&quot;murl&quot;:&quot;https://img.example.com/second.png&quot;,&quot;purl&quot;:&quot;https://example.com/two&quot;,&quot;t&quot;:&quot;第二张&quot;}"></a>
  `;
  const results = parseBingImageHtml(html);
  assert.equal(results.length, 2);
  assert.deepEqual(results[0], {
    imageUrl: 'https://img.example.com/hello.jpg',
    pageUrl: 'https://example.com/page',
    title: '你好手语',
  });
  assert.equal(results[1].imageUrl, 'https://img.example.com/second.png');
});

test('忽略损坏的 JSON 结果，不影响其他候选', () => {
  const html = '<a m="{broken"></a><a m="{&quot;murl&quot;:&quot;https://img.example.com/ok.jpg&quot;}"></a>';
  const results = parseBingImageHtml(html);
  assert.equal(results.length, 1);
  assert.equal(results[0].imageUrl, 'https://img.example.com/ok.jpg');
  assert.equal(parseBingImageHtml('').length, 0);
});

test('只接受公网 HTTPS 图片地址', () => {
  assert.equal(isSafeRemoteUrl('https://img.example.com/a.jpg'), true);
  assert.equal(isSafeRemoteUrl('http://img.example.com/a.jpg'), false);
  assert.equal(isSafeRemoteUrl('https://localhost/a.jpg'), false);
  assert.equal(isSafeRemoteUrl('https://127.0.0.1/a.jpg'), false);
  assert.equal(isSafeRemoteUrl('https://192.168.1.2/a.jpg'), false);
  assert.equal(isSafeRemoteUrl('https://10.0.0.8/a.jpg'), false);
  assert.equal(isSafeRemoteUrl('https://img.example.com:8443/a.jpg'), false);
  assert.equal(isSafeRemoteUrl('https://user:pass@img.example.com/a.jpg'), false);
  assert.equal(isSafeRemoteUrl('not-a-url'), false);
});

test('把空图片和站内占位图视为待补图', () => {
  assert.equal(isPlaceholderImageUrl(''), true);
  assert.equal(isPlaceholderImageUrl('/test-images/placeholder-sign.svg'), true);
  assert.equal(isPlaceholderImageUrl('/test-images/placeholder-daily.svg'), true);
  assert.equal(isPlaceholderImageUrl('/uploads/123.png'), false);
  assert.equal(isPlaceholderImageUrl('https://img.example.com/sign.jpg'), false);
  assert.equal(isPlaceholderImageUrl('/test-images/other.svg'), false);
});

test('从 PNG、GIF、JPEG 头部读取宽高', () => {
  const png = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
  png.writeUInt32BE(640, 16);
  png.writeUInt32BE(360, 20);
  assert.deepEqual(detectImageSize(png), { width: 640, height: 360 });

  const gif = Buffer.alloc(10);
  gif.write('GIF89a', 0, 'ascii');
  gif.writeUInt16LE(320, 6);
  gif.writeUInt16LE(180, 8);
  assert.deepEqual(detectImageSize(gif), { width: 320, height: 180 });

  const jpeg = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x01, 0x0e, 0x02, 0x95, 0x00,
  ]);
  assert.deepEqual(detectImageSize(jpeg), { width: 661, height: 270 });
  assert.equal(detectImageSize(Buffer.from('<html>')), null);
});

test('根据文件头识别常见图片格式', () => {
  assert.equal(detectImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'png');
  assert.equal(detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'jpg');
  assert.equal(detectImageType(Buffer.from('GIF89a', 'ascii')), 'gif');
  assert.equal(detectImageType(Buffer.from('RIFF0000WEBP', 'ascii')), 'webp');
  assert.equal(detectImageType(Buffer.from('<html>')), null);
});
