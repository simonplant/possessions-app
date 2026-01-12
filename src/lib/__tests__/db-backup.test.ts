/**
 * Tests for database backup and restore scripts
 *
 * These tests verify:
 * - Backup and restore scripts exist and are executable
 * - Scripts show proper help output
 * - npm scripts are configured correctly
 * - Documentation contains required backup information
 */

import { execSync } from 'child_process';
import { existsSync, accessSync, constants, readFileSync } from 'fs';
import { resolve } from 'path';

// __dirname is src/lib/__tests__, so go up 3 levels to project root
const projectRoot = resolve(__dirname, '../../..');
const backupScript = resolve(projectRoot, 'scripts/db-backup.sh');
const restoreScript = resolve(projectRoot, 'scripts/db-restore.sh');
const deploymentDoc = resolve(projectRoot, 'DEPLOYMENT.md');
const packageJson = resolve(projectRoot, 'package.json');

describe('database backup scripts', () => {
  describe('db-backup.sh', () => {
    it('script file exists', () => {
      expect(existsSync(backupScript)).toBe(true);
    });

    it('script is executable', () => {
      expect(() => accessSync(backupScript, constants.X_OK)).not.toThrow();
    });

    it('displays help with --help flag', () => {
      const output = execSync(`${backupScript} --help`, {
        encoding: 'utf8',
      });
      expect(output).toContain('Usage:');
      expect(output).toContain('--output-dir');
      expect(output).toContain('DATABASE_URL');
    });

    it('requires DATABASE_URL environment variable', () => {
      // Run without DATABASE_URL and expect exit code 1
      try {
        execSync(`unset DATABASE_URL && ${backupScript}`, {
          encoding: 'utf8',
          env: { ...process.env, DATABASE_URL: '' },
        });
        fail('Expected script to fail without DATABASE_URL');
      } catch (error) {
        const err = error as { stderr?: string; stdout?: string };
        const output = err.stderr || err.stdout || '';
        expect(output).toContain('DATABASE_URL');
      }
    });

    it('uses pg_dump for backup', () => {
      const scriptContent = readFileSync(backupScript, 'utf8');
      expect(scriptContent).toContain('pg_dump');
    });

    it('compresses output with gzip', () => {
      const scriptContent = readFileSync(backupScript, 'utf8');
      expect(scriptContent).toContain('gzip');
      expect(scriptContent).toContain('.sql.gz');
    });

    it('includes timestamp in backup filename', () => {
      const scriptContent = readFileSync(backupScript, 'utf8');
      expect(scriptContent).toMatch(/possessions_.*\$.*TIMESTAMP/);
    });

    it('verifies backup file after creation', () => {
      const scriptContent = readFileSync(backupScript, 'utf8');
      expect(scriptContent).toContain('Verification');
    });
  });

  describe('db-restore.sh', () => {
    it('script file exists', () => {
      expect(existsSync(restoreScript)).toBe(true);
    });

    it('script is executable', () => {
      expect(() => accessSync(restoreScript, constants.X_OK)).not.toThrow();
    });

    it('displays help with --help flag', () => {
      const output = execSync(`${restoreScript} --help`, {
        encoding: 'utf8',
      });
      expect(output).toContain('Usage:');
      expect(output).toContain('--file');
      expect(output).toContain('DATABASE_URL');
    });

    it('requires --file argument', () => {
      try {
        execSync(`${restoreScript}`, {
          encoding: 'utf8',
          env: { ...process.env, DATABASE_URL: 'postgresql://test@localhost/test' },
        });
        fail('Expected script to fail without --file argument');
      } catch (error) {
        const err = error as { stderr?: string; stdout?: string };
        const output = err.stderr || err.stdout || '';
        expect(output).toContain('--file');
      }
    });

    it('supports dry-run mode', () => {
      const scriptContent = readFileSync(restoreScript, 'utf8');
      expect(scriptContent).toContain('--dry-run');
      expect(scriptContent).toContain('DRY_RUN');
    });

    it('supports --yes flag to skip confirmation', () => {
      const scriptContent = readFileSync(restoreScript, 'utf8');
      expect(scriptContent).toContain('--yes');
      expect(scriptContent).toContain('SKIP_CONFIRM');
    });

    it('uses psql for restore', () => {
      const scriptContent = readFileSync(restoreScript, 'utf8');
      expect(scriptContent).toContain('psql');
    });

    it('verifies restore completed successfully', () => {
      const scriptContent = readFileSync(restoreScript, 'utf8');
      expect(scriptContent).toContain('Verification');
    });

    it('warns about data loss', () => {
      const scriptContent = readFileSync(restoreScript, 'utf8');
      expect(scriptContent).toMatch(/WARNING|CAUTION|DROP/i);
    });
  });

  describe('npm scripts', () => {
    let pkg: { scripts?: Record<string, string> };

    beforeAll(() => {
      pkg = JSON.parse(readFileSync(packageJson, 'utf8'));
    });

    it('has db:backup script', () => {
      expect(pkg.scripts).toHaveProperty('db:backup');
      expect(pkg.scripts!['db:backup']).toContain('db-backup.sh');
    });

    it('has db:restore script', () => {
      expect(pkg.scripts).toHaveProperty('db:restore');
      expect(pkg.scripts!['db:restore']).toContain('db-restore.sh');
    });
  });

  describe('DEPLOYMENT.md documentation', () => {
    let docContent: string;

    beforeAll(() => {
      docContent = readFileSync(deploymentDoc, 'utf8');
    });

    it('documents backup procedure', () => {
      expect(docContent).toContain('## Backup Strategy');
      expect(docContent).toContain('npm run db:backup');
    });

    it('documents restore procedure', () => {
      expect(docContent).toContain('### Restore Procedure');
      expect(docContent).toContain('npm run db:restore');
    });

    it('documents backup retention policy', () => {
      expect(docContent).toContain('### Backup Retention Policy');
      expect(docContent).toContain('Daily');
      expect(docContent).toContain('Weekly');
      expect(docContent).toContain('Monthly');
    });

    it('includes disaster recovery procedure', () => {
      expect(docContent).toContain('### Disaster Recovery Procedure');
    });

    it('includes backup verification checklist', () => {
      expect(docContent).toContain('### Backup Verification Checklist');
    });

    it('documents Digital Ocean managed database backups', () => {
      expect(docContent).toContain('Digital Ocean');
      expect(docContent).toContain('Point-in-time recovery');
    });

    it('documents typical backup sizes', () => {
      expect(docContent).toContain('### Typical Backup Sizes');
      expect(docContent).toContain('< 100MB');
      expect(docContent).toContain('< 10 min');
    });

    it('includes pre-migration backup checklist', () => {
      expect(docContent).toContain('### Pre-Migration Backup Checklist');
    });
  });
});
