const { createServer } = require('node:net');
const { appendFileSync } = require('node:fs');

const rejectedOnce = new Set();

const server = createServer((socket) => {
  let buffer = '';
  let recipient = '';
  let message = null;
  socket.setEncoding('utf8');
  socket.write('220 localhost ESMTP test fixture\r\n');
  socket.on('data', (chunk) => {
    buffer += chunk;
    let end = buffer.indexOf('\r\n');
    while (end >= 0) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (message !== null) {
        if (line === '.') {
          appendFileSync(
            process.env.ISO_SMTP_CAPTURE,
            JSON.stringify({ recipient, message: message.join('\r\n') }) + '\n',
          );
          message = null;
          if (recipient.startsWith('<uncertain-')) socket.destroy();
          else socket.write('250 message accepted\r\n');
        } else message.push(line);
      } else if (/^(EHLO|HELO) /i.test(line)) socket.write('250 localhost\r\n');
      else if (/^MAIL FROM:/i.test(line)) {
        recipient = '';
        socket.write('250 sender accepted\r\n');
      } else if (/^RCPT TO:/i.test(line) && !recipient) {
        const address = line.slice(8).trim();
        if (address.startsWith('<retry-') && !rejectedOnce.has(address)) {
          rejectedOnce.add(address);
          socket.write('450 mailbox temporarily unavailable\r\n');
        } else {
          recipient = address;
          socket.write('250 recipient accepted\r\n');
        }
      } else if (line === 'DATA' && recipient) {
        message = [];
        socket.write('354 end with a period\r\n');
      } else if (line === 'QUIT') socket.end('221 goodbye\r\n');
      else socket.write('550 unexpected command\r\n');
      end = buffer.indexOf('\r\n');
    }
  });
});

server.listen(5525, '127.0.0.1');
