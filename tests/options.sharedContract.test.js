import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as commander from '../index.js';
import { createTestCommand } from './testHelpers.js';

describe('shared option contract across command levels', () => {
  test('parses ancestor options after a subcommand and exposes them from the leaf', () => {
    const program = createTestCommand();
    program
      .enableSharedOptions()
      .option('--region <region>', 'deployment region', 'default-region')
      .option('--tier <tier>', 'release tier', 'standard');
    const deploy = program
      .command('deploy')
      .option('--package <package>', 'release package');
    let actionOptions;
    deploy.action((options) => {
      actionOptions = options;
    });

    program.parse(
      [
        'deploy',
        '--region',
        'us-east',
        '--tier',
        'premium',
        '--package',
        'app.tgz',
      ],
      { from: 'user' },
    );

    assert.equal(deploy.opts().region, 'us-east');
    assert.equal(deploy.opts().tier, 'premium');
    assert.equal(deploy.opts().package, 'app.tgz');
    assert.equal(actionOptions.region, 'us-east');
    assert.equal(program.opts().region, 'us-east');
  });

  test('parses ancestor options before a subcommand', () => {
    const program = createTestCommand();
    program.enableSharedOptions().option('--region <region>');
    const deploy = program
      .command('deploy')
      .option('--package <package>')
      .action(() => {});

    program.parse(['--region', 'cn-east', 'deploy', '--package', 'app.tgz'], {
      from: 'user',
    });

    assert.equal(deploy.opts().region, 'cn-east');
    assert.equal(deploy.opts().package, 'app.tgz');
  });

  test('uses the latest explicit assignment when the same name exists at two levels', () => {
    const program = createTestCommand();
    program
      .enableSharedOptions()
      .option('--region <region>', 'root region', 'root-default');
    const deploy = program
      .command('deploy')
      .option('--region <region>', 'subcommand region', 'sub-default')
      .action(() => {});

    program.parse(
      ['--region', 'root-first', 'deploy', '--region', 'sub-last'],
      { from: 'user' },
    );

    assert.equal(program.getOptionValue('region'), 'root-first');
    assert.equal(deploy.getOptionValue('region'), 'sub-last');
    assert.equal(deploy.opts().region, 'sub-last');
    assert.equal(deploy.optsWithGlobals().region, 'sub-last');
    assert.equal(deploy.getOptionValueSourceWithGlobals('region'), 'cli');
  });

  test('uses the latest assignment when one shared option is given on both sides of the subcommand', () => {
    const program = createTestCommand();
    program.enableSharedOptions().option('--region <region>');
    const deploy = program.command('deploy').action(() => {});

    program.parse(['--region', 'first', 'deploy', '--region', 'second'], {
      from: 'user',
    });

    assert.equal(program.getOptionValue('region'), 'second');
    assert.equal(deploy.opts().region, 'second');
  });

  test('keeps repeated parse calls deterministic and resets previous values', () => {
    const program = createTestCommand();
    program
      .enableSharedOptions()
      .option('--region <region>', 'region', 'default');
    const deploy = program
      .command('deploy')
      .option('--package <package>')
      .action(() => {});

    program.parse(['--region', 'first', 'deploy', '--package', 'a'], {
      from: 'user',
    });
    assert.equal(deploy.opts().region, 'first');
    assert.equal(deploy.opts().package, 'a');

    program.parse(['deploy', '--package', 'b'], { from: 'user' });
    assert.equal(deploy.opts().region, 'default');
    assert.equal(deploy.opts().package, 'b');

    program.parse(['deploy', '--region', 'last', '--package', 'c'], {
      from: 'user',
    });
    assert.equal(deploy.opts().region, 'last');
    assert.equal(deploy.opts().package, 'c');
  });

  test('makes the Global Options help section use the same parseable ancestor options', () => {
    const program = createTestCommand();
    program.enableSharedOptions().option('--region <region>', 'region');
    const deploy = program
      .command('deploy')
      .option('--package <package>')
      .action(() => {});

    const help = deploy.helpInformation();
    assert.match(help, /Global Options:/);
    assert.match(help, /--region <region>/);

    assert.doesNotThrow(() => {
      program.parse(['deploy', '--region', 'cn-east', '--package', 'app.tgz'], {
        from: 'user',
      });
    });
    assert.equal(deploy.opts().region, 'cn-east');
  });

  test('enforces a shared mandatory option even when it has a default value', () => {
    const program = createTestCommand();
    program
      .enableSharedOptions()
      .requiredOption('--region <region>', 'region', 'default-region');
    program.command('deploy').action(() => {});

    assert.throws(() => program.parse(['deploy'], { from: 'user' }), {
      code: 'commander.missingMandatoryOptionValue',
    });

    assert.doesNotThrow(() => {
      program.parse(['--region', 'cn-east', 'deploy'], { from: 'user' });
    });
  });

  test('keeps the historical mandatory-with-default behaviour without shared mode', () => {
    const program = createTestCommand();
    program.requiredOption('--region <region>', 'region', 'default-region');
    program.command('deploy').action(() => {});

    assert.doesNotThrow(() => program.parse(['deploy'], { from: 'user' }));
  });

  test('supports positional options and subcommand passThrough together', () => {
    const program = createTestCommand();
    program
      .enablePositionalOptions()
      .enableSharedOptions()
      .option('--region <region>');
    const deploy = program
      .command('deploy')
      .argument('[args...]')
      .passThroughOptions()
      .option('--local')
      .action(() => {});

    program.parse(['deploy', '--region', 'cn-east', '--local', 'artifact'], {
      from: 'user',
    });

    assert.equal(deploy.opts().region, 'cn-east');
    assert.equal(deploy.opts().local, true);
    assert.deepEqual(deploy.args, ['artifact']);
  });

  test('remains opt-in for positional layer boundaries', () => {
    const program = createTestCommand();
    program.enablePositionalOptions().option('--region <region>');
    program.command('deploy').action(() => {});

    assert.throws(
      () => program.parse(['deploy', '--region', 'cn-east'], { from: 'user' }),
      { code: 'commander.unknownOption' },
    );
  });
});

describe('cross-level option conflicts', () => {
  test('detects a conflict declared on the root with a kebab-case subcommand option', () => {
    const program = createTestCommand();
    program.addOption(
      new commander.Option('--full-export', 'full export').conflicts([
        'partial-export',
      ]),
    );
    program
      .command('export')
      .addOption(new commander.Option('--partial-export', 'partial export'))
      .action(() => {});

    assert.throws(
      () =>
        program.parse(['--full-export', 'export', '--partial-export'], {
          from: 'user',
        }),
      {
        code: 'commander.conflictingOption',
        message:
          "error: option '--full-export' cannot be used with option '--partial-export'",
      },
    );
  });

  test('detects a conflict declared by a subcommand against a root option in shared mode', () => {
    const program = createTestCommand();
    program.enableSharedOptions().addOption(new commander.Option('--all'));
    program
      .command('export')
      .addOption(new commander.Option('--partial').conflicts(['all']))
      .action(() => {});

    assert.throws(
      () => program.parse(['export', '--partial', '--all'], { from: 'user' }),
      { code: 'commander.conflictingOption' },
    );
  });
});
