import {join} from 'path';
import type {ApplicationContract} from '@ioc:Adonis/Core/Application';

type Sink = {
  installCommand: (cmd: {command: string}) => void;
  publishStub: (src: string, dest: string) => Promise<void> | void;
  yellow: (s: string) => string;
  green: (s: string) => string;
};

export default async function instructions(
  projectRoot: string,
  app: ApplicationContract,
  sink: Sink
): Promise<void> {
  const configStub = join(__dirname, 'templates', 'config.txt');
  await sink.publishStub(configStub, join(projectRoot, 'config', 'email-guard.ts'));
  // eslint-disable-next-line no-console
  console.log(sink.green('  ✔  config/email-guard.ts created'));
}
