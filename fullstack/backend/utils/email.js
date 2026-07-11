import nodemailer from 'nodemailer';
import '../config/env.js';

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});

export const sendOtpMail = async (email, otp, action) => {
    try {
        let subject = '';
        let htmlContent = '';

        if (action === 'userverification') {
            subject = 'Verify your AgriSmart Account';
            htmlContent = `
                <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e0e0e0;border-radius:12px">
                    <h2 style="color:#1a5c2a;text-align:center">Welcome to AgriSmart!</h2>
                    <p style="color:#333;font-size:16px">Use the verification code below to complete your registration:</p>
                    <div style="background:#e8f5e2;padding:24px;text-align:center;border-radius:8px;margin:24px 0">
                        <h1 style="color:#2d8a3e;font-size:42px;letter-spacing:10px;margin:0">${otp}</h1>
                    </div>
                    <p style="color:#555;font-size:14px">This code expires in <strong>10 minutes</strong>. Do not share it with anyone.</p>
                    <hr style="border:0;border-top:1px solid #eee;margin:20px 0"/>
                    <p style="color:#888;font-size:12px;text-align:center">If you did not create an AgriSmart account, please ignore this email.</p>
                </div>`;
        } else if (action === 'passwordreset') {
            subject = 'AgriSmart Password Reset OTP';
            htmlContent = `
                <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e0e0e0;border-radius:12px">
                    <h2 style="color:#1a5c2a;text-align:center">Password Reset Request</h2>
                    <p style="color:#333;font-size:16px">Use the OTP below to reset your password:</p>
                    <div style="background:#e8f5e2;padding:24px;text-align:center;border-radius:8px;margin:24px 0">
                        <h1 style="color:#2d8a3e;font-size:42px;letter-spacing:10px;margin:0">${otp}</h1>
                    </div>
                    <p style="color:#555;font-size:14px">This code expires in <strong>10 minutes</strong>.</p>
                    <hr style="border:0;border-top:1px solid #eee;margin:20px 0"/>
                    <p style="color:#888;font-size:12px;text-align:center">If you did not request a password reset, please ignore this email.</p>
                </div>`;
        }

        const info = await transporter.sendMail({
            from: `"AgriSmart Team" <${process.env.EMAIL_USER}>`,
            to: email,
            subject,
            html: htmlContent,
        });

        return info;
    } catch (error) {
        console.error('Email send error:', error);
        return null;
    }
};
