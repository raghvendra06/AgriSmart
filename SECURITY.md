# Security Guidelines - AgriSmart

## Important: Never Commit Sensitive Data

### What's Protected:
- `.env` files with passwords
- API keys
- Database credentials
- JWT secrets
- Email passwords

### Setup Instructions:

#### For New Developers:
1. Clone the repository
2. Copy `.env.example` to `.env`:
   ```bash
   cp fullstack/backend/.env.example fullstack/backend/.env
   ```
3. Fill in the actual credentials (get from team lead)
4. **DO NOT** commit `.env` file

#### Environment Variables to Secure:

**Backend (.env)**
```
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=change_me_never_commit
DB_NAME=real_agrismart
JWT_SECRET=unique_random_secret_key
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_specific_password
```

### Password Change Instructions:

1. **Database Password:**
   ```sql
   ALTER USER 'root'@'localhost' IDENTIFIED BY 'new_strong_password';
   FLUSH PRIVILEGES;
   ```

2. **Update .env:**
   - Edit `fullstack/backend/.env`
   - Update `DB_PASSWORD=new_strong_password`
   - Do NOT commit this file

3. **Gmail App Password:**
   - Go to https://myaccount.google.com/security
   - Enable 2-Step Verification
   - Generate App Password for Gmail
   - Use that password in `EMAIL_PASS`

### Best Practices:

**DO:**
- Keep `.env` in `.gitignore`
- Use strong passwords (12+ characters, mixed case, symbols)
- Use different passwords for dev/prod
- Share credentials through secure channels only (1password, vault, etc.)
- Rotate credentials regularly
- Use environment-specific configs

**DON'T:**
- Commit `.env` files
- Share credentials in chat/email
- Use simple passwords
- Use same password for all environments
- Log sensitive data
- Push to public repositories with credentials

### For Production:

1. Use environment variable management:
   - AWS Secrets Manager
   - HashiCorp Vault
   - Azure Key Vault
   - Google Cloud Secret Manager

2. Never store secrets in code
3. Use encrypted .env files
4. Implement rotation policies
5. Audit credential access

### Git Commands to Clean Up:

If you accidentally committed .env:
```bash
# Remove from git history
git rm --cached frontend/backend/.env
git commit --amend --no-edit

# Force push (careful!)
git push origin branch-name --force-with-lease
```

---

**Remember:** Security is everyone's responsibility! 
