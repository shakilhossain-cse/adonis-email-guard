import * as dns from 'dns/promises';
import * as net from 'net';

import type {
  EmailValidationResult,
  ValidateEmailOptions,
} from '@ioc:Adonis/Addons/EmailGuard';

import {
  DISPOSABLE_DOMAINS,
  POPULAR_DOMAINS,
  SPAM_TRAP_DOMAINS,
  SPAM_TRAP_LOCALPARTS,
} from './disposable-domains';

const SYNTAX_RE =
  /^(?=.{1,254}$)(?=.{1,64}@)[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

export type ValidatorConstructorOptions = {
  checkSmtp?: boolean;
  fromAddress?: string;
  smtpTimeoutMs?: number;
  extraDisposableDomains?: string[];
  extraSpamTrapDomains?: string[];
};

export class EmailValidator {
  private readonly disposable: Set<string>;
  private readonly spamTrap: Set<string>;
  private readonly defaultOptions: Required<
    Pick<ValidatorConstructorOptions, 'checkSmtp' | 'smtpTimeoutMs'>
  > & {fromAddress?: string};

  constructor(opts: ValidatorConstructorOptions = {}) {
    this.disposable = new Set([
      ...DISPOSABLE_DOMAINS,
      ...(opts.extraDisposableDomains ?? []).map(d => d.toLowerCase()),
    ]);
    this.spamTrap = new Set([
      ...SPAM_TRAP_DOMAINS,
      ...(opts.extraSpamTrapDomains ?? []).map(d => d.toLowerCase()),
    ]);
    this.defaultOptions = {
      checkSmtp: opts.checkSmtp ?? false,
      smtpTimeoutMs: opts.smtpTimeoutMs ?? 5000,
      fromAddress: opts.fromAddress,
    };
  }

  public checkSyntax(email: string): boolean {
    return typeof email === 'string' && SYNTAX_RE.test(email);
  }

  public isDisposableDomain(domain: string): boolean {
    return this.disposable.has(domain.toLowerCase());
  }

  public isSpamTrap(email: string): boolean {
    const [local, domain] = email.toLowerCase().split('@');
    if (!domain) return false;
    if (this.spamTrap.has(domain)) return true;
    if (SPAM_TRAP_LOCALPARTS.includes(local)) return true;
    return false;
  }

  public suggestDomain(domain: string): string | undefined {
    const d = domain.toLowerCase();
    if (POPULAR_DOMAINS.includes(d)) return undefined;

    let best: {domain: string; dist: number} | undefined;
    for (const candidate of POPULAR_DOMAINS) {
      const dist = levenshtein(d, candidate);
      if (dist === 0) return undefined;
      if (!best || dist < best.dist) best = {domain: candidate, dist};
    }
    if (best && best.dist <= 2 && best.dist / best.domain.length <= 0.3) {
      return best.domain;
    }
    return undefined;
  }

  public async resolveMxHost(domain: string): Promise<string | undefined> {
    try {
      const records = await dns.resolveMx(domain);
      if (!records.length) return undefined;
      records.sort((a, b) => a.priority - b.priority);
      return records[0].exchange;
    } catch {
      return undefined;
    }
  }

  public async validate(
    email: string,
    options: ValidateEmailOptions = {}
  ): Promise<EmailValidationResult> {
    const merged = {...this.defaultOptions, ...options};

    const result: EmailValidationResult = {
      valid: false,
      email,
      checks: {syntax: false, mx: false, smtp: null, disposable: false, spamTrap: false},
    };

    if (!this.checkSyntax(email)) {
      result.reason = 'Invalid email syntax';
      return result;
    }
    result.checks.syntax = true;

    const domain = email.split('@')[1].toLowerCase();

    const suggestion = this.suggestDomain(domain);
    if (suggestion) result.suggestion = `${email.split('@')[0]}@${suggestion}`;

    if (this.isDisposableDomain(domain)) {
      result.checks.disposable = true;
      result.reason = 'Disposable email domain';
      return result;
    }

    if (this.isSpamTrap(email)) {
      result.checks.spamTrap = true;
      result.reason = 'Known spam trap address';
      return result;
    }

    const mxHost = await this.resolveMxHost(domain);
    if (!mxHost) {
      result.reason = 'No MX records found for domain';
      return result;
    }
    result.checks.mx = true;
    result.mxHost = mxHost;

    if (merged.checkSmtp) {
      const probe = await smtpProbe(
        mxHost,
        email,
        merged.fromAddress || `verify@${domain}`,
        merged.smtpTimeoutMs
      );
      result.checks.smtp = probe.ok;
      if (!probe.ok) {
        result.reason = probe.reason || 'SMTP handshake failed';
        return result;
      }
    }

    result.valid = true;
    return result;
  }
}

async function smtpProbe(
  mxHost: string,
  email: string,
  fromAddress: string,
  timeoutMs: number
): Promise<{ok: boolean; reason?: string}> {
  return new Promise(resolve => {
    const socket = net.createConnection(25, mxHost);
    let stage = 0;
    let buffer = '';
    let settled = false;

    const finish = (ok: boolean, reason?: string) => {
      if (settled) return;
      settled = true;
      try {
        socket.write('QUIT\r\n');
      } catch {
        /* noop */
      }
      socket.destroy();
      resolve({ok, reason});
    };

    socket.setTimeout(timeoutMs);
    socket.on('timeout', () => finish(false, 'SMTP timeout'));
    socket.on('error', err => finish(false, `SMTP error: ${err.message}`));

    socket.on('data', chunk => {
      buffer += chunk.toString('utf8');
      if (!buffer.endsWith('\r\n')) return;
      const line = buffer.trim().split('\r\n').pop() || '';
      const code = parseInt(line.slice(0, 3), 10);
      buffer = '';

      if (stage === 0) {
        if (code !== 220) return finish(false, `Bad greeting: ${line}`);
        stage = 1;
        socket.write(`EHLO ${fromAddress.split('@')[1] || 'localhost'}\r\n`);
      } else if (stage === 1) {
        if (code !== 250) return finish(false, `EHLO rejected: ${line}`);
        stage = 2;
        socket.write(`MAIL FROM:<${fromAddress}>\r\n`);
      } else if (stage === 2) {
        if (code !== 250) return finish(false, `MAIL FROM rejected: ${line}`);
        stage = 3;
        socket.write(`RCPT TO:<${email}>\r\n`);
      } else if (stage === 3) {
        if (code === 250 || code === 251) return finish(true);
        return finish(false, `RCPT TO rejected (${code}): ${line}`);
      }
    });
  });
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}
