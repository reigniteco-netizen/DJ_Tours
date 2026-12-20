// Booking emails. Without SMTP settings they are printed in the server console instead.
const nodemailer = require('nodemailer');
const { money } = require('../public/js/pricing');
const env = process.env;
const ready = Boolean(env.SMTP_HOST && (!env.SMTP_USER || env.SMTP_PASS));
const transport = ready && nodemailer.createTransport({
  host: env.SMTP_HOST, port: Number(env.SMTP_PORT) || 465, secure: env.SMTP_SECURE !== 'false',
  connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
  auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
});

async function send(biz, message) {
  if (!transport) return console.log(`\n--- Email not set up. Would send to ${message.to}: "${message.subject}" ---\n${message.text}\n---\n`);
  await transport.sendMail({ from: env.MAIL_FROM || { name: biz.name, address: env.SMTP_USER || biz.email }, ...message });
}

const details = (b) => [
  `Reference: ${b.ref}`, `${b.type === 'transfer' ? 'Ride' : 'Tour'}: ${b.tourName}`, `Date: ${b.date} at ${b.time}`,
  `Guests: ${b.guests}`, `Pickup: ${b.pickup}`, b.dropoff && `Drop-off: ${b.dropoff}`,
  b.travel && `Ship or flight: ${b.travel}`, b.flightTime && `Flight leaves at: ${b.flightTime}`,
  b.back && `Return: ${b.back.date}, pickup at ${b.back.time}\nReturn pickup: ${b.back.pickup}\nReturn drop-off: ${b.back.dropoff}\nReturn flight: ${b.back.travel}, leaves at ${b.back.flightTime}`, `Total: US${money(b.total)}`, b.sign && `Welcome sign: ${b.sign}`, b.type === 'transfer' && b.dropoff && `Large bags: ${b.bags || 0}`, b.childSeats && `Child seats: ${b.childSeats}`, b.notes && `Notes: ${b.notes}`,
].filter(Boolean).join('\n');

const OPENING = {
  requested: ['We have your booking request', 'Thank you for your request. We will check the date and confirm with you shortly. Nothing has been charged.'],
  confirmed: ['Your booking is confirmed', 'Good news: your booking is confirmed. We look forward to meeting you.'],
  cancelled: ['Your booking is cancelled', 'Your booking has been cancelled. If you did not expect this, please contact us.'],
};

function toCustomer(biz, b, kind) {
  const [subject, opening] = OPENING[kind];
  return send(biz, {
    to: b.email, replyTo: biz.email, subject: `${subject}: ${b.ref}`,
    text: `Hello ${b.name},\n\n${opening}\n\n${details(b)}\n\nQuestions? Call or WhatsApp ${biz.phone}, or reply to this email.\n\n${biz.name}`,
  });
}
const toOwner = (biz, b) => send(biz, {
  to: env.NOTIFY_EMAIL || biz.email, replyTo: b.email, subject: `New booking request ${b.ref}: ${b.tourName}, ${b.date}`,
  text: `${details(b)}\n\nName: ${b.name}\nPhone: ${b.phone}\nEmail: ${b.email}\n\nOpen the admin page to confirm or decline it.`,
});

module.exports = { ready, toCustomer, toOwner };
