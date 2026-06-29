import type Configure from '@adonisjs/core/commands/configure'

import { stubsRoot } from './stubs/main.js'

export async function configure(command: Configure): Promise<void> {
  const codemods = await command.createCodemods()

  await codemods.makeUsingStub(stubsRoot, 'config/email_guard.stub', {})

  await codemods.updateRcFile((rcFile) => {
    rcFile.addProvider('@ezycourse/adonis-email-guard/email_guard_provider')
  })
}
