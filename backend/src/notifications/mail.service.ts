import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

/**
 * Sends email through SMTP when SMTP_HOST is configured. Without SMTP settings
 * (local development, tests) messages are rendered with nodemailer's JSON
 * transport and logged, so nothing leaves the machine.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: nodemailer.Transporter;
  readonly enabled: boolean;
  private readonly from: string;

  constructor() {
    this.enabled = !!process.env.SMTP_HOST;
    this.from = process.env.MAIL_FROM || "Lone Star Hospitality Portal <no-reply@lonestarhospitality.com>";
    this.transporter = this.enabled
      ? nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT || 587),
          secure: process.env.SMTP_SECURE === 'true',
          auth: process.env.SMTP_USER
            ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
            : undefined,
        })
      : nodemailer.createTransport({ jsonTransport: true });
  }

  async send(to: string | string[], subject: string, text: string): Promise<boolean> {
    const recipients = (Array.isArray(to) ? to : [to]).filter(Boolean);
    if (recipients.length === 0) return false;
    try {
      await this.transporter.sendMail({ from: this.from, to: recipients.join(', '), subject, text });
      if (!this.enabled) {
        this.logger.debug(`[mail disabled] would send "${subject}" to ${recipients.length} recipient(s)`);
      }
      return true;
    } catch (err: any) {
      this.logger.warn(`Email "${subject}" failed: ${err?.message || err}`);
      return false;
    }
  }
}
