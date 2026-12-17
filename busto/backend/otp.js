import crypto from "node:crypto";
import nodemailer from "nodemailer";

const pending = new Map();
const TTL = 10 * 60 * 1000;
const clean = (v) => String(v || "").trim().toLowerCase();

async function sendOtp(type, email, data = {}) {
  const otp = String(crypto.randomInt(100000, 1000000));
  pending.set(`${type}:${email}`, { otp, data, expires: Date.now() + TTL, tries: 0 });
  const { SMTP_USER, SMTP_PASS } = process.env;
  // .env-ൽ SMTP ഇല്ലെങ്കിൽ testing-നായി console-ൽ കാണിക്കും
  if (!SMTP_USER || !SMTP_PASS) return console.log(`[TEST OTP] ${type} ${email}: ${otp}`);
  await nodemailer.createTransport({ service: "gmail", auth: { user: SMTP_USER, pass: SMTP_PASS } }).sendMail({
    from: `BUSTO <${SMTP_USER}>`,
    to: email,
    subject: "Your BUSTO OTP",
    text: `Your BUSTO OTP is ${otp}. It expires in 10 minutes.`
  });
}

const weak = (password) => password.length < 6 || !/^[A-Z]/.test(password) || !/[^A-Za-z0-9]/.test(password);
const RULE = "Password needs 6+ characters, an uppercase first letter and a special character.";

function checkOtp(type, email, otp) {
  const key = `${type}:${email}`;
  const p = pending.get(key);
  if (!p || p.expires < Date.now() || ++p.tries > 5) return null;
  if (p.otp !== String(otp)) return null;
  pending.delete(key);
  return p.data;
}

export default function otpRoutes(app, { users, hash, limit }) {
  const route = (path, handler) =>
    app.post(`/api/auth/${path}`, limit(20), async (req, res, next) => {
      try { await handler(req.body || {}, res); } catch (e) { next(e); }
    });
  const bad = (res, error, code = 400) => res.status(code).json({ error });
  const makePassword = (password) => {
    const salt = crypto.randomBytes(16).toString("hex");
    return { salt, hash: hash(password, Buffer.from(salt, "hex")) };
  };

  route("register/request-otp", async (b, res) => {
    const name = String(b.name || "").trim(), email = clean(b.email), password = String(b.password || "");
    if (!name || !email || !password) return bad(res, "Please fill in all fields.");
    if (weak(password)) return bad(res, RULE);
    if (await users.findOne({ email })) return bad(res, "Already registered. Please log in.", 409);
    await sendOtp("register", email, { name, email, ...makePassword(password) });
    res.json({ ok: true });
  });

  route("register/verify-otp", async (b, res) => {
    const data = checkOtp("register", clean(b.email), b.otp);
    if (!data) return bad(res, "Invalid or expired OTP.");
    await users.insertOne({ ...data, createdAt: new Date() });
    res.status(201).json({ user: { name: data.name, email: data.email } });
  });

  route("forgot-password/request-otp", async (b, res) => {
    const email = clean(b.email);
    if (await users.findOne({ email })) await sendOtp("reset", email);
    res.json({ ok: true });
  });

  route("forgot-password/reset", async (b, res) => {
    const email = clean(b.email), password = String(b.password || "");
    if (weak(password)) return bad(res, RULE);
    if (!checkOtp("reset", email, b.otp)) return bad(res, "Invalid or expired OTP.");
    await users.updateOne({ email }, { $set: makePassword(password) });
    res.json({ ok: true });
  });
}