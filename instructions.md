# adonis-email-guard

Setup steps after install:

1. **Run the configure command** (already done if you used `node ace configure @ezycourse/adonis-email-guard`). This copies `config/email-guard.ts` into your app.

2. **Verify the provider was registered** in `.adonisrc.json`:

   ```json
   {
     "providers": ["./providers/AppProvider", "@ezycourse/adonis-email-guard"]
   }
   ```

3. **Verify types** in `tsconfig.json`:

   ```json
   {
     "compilerOptions": {
       "types": ["@adonisjs/core", "@adonisjs/lucid", "@ezycourse/adonis-email-guard"]
     }
   }
   ```

4. **Boot your app**. The suppression table is created automatically (default `email_suppressions`). To opt out, set `autoCreateTable: false` in `config/email-guard.ts` and create the table yourself.

5. **Use it:**

   ```ts
   import EmailGuard from '@ioc:Adonis/Addons/EmailGuard';

   const result = await EmailGuard.check('user@example.com', {recordFailures: true});
   if (!result.valid || result.suppressed) {
     // do not send
   }
   ```
