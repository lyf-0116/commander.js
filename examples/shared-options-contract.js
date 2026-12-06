#!/usr/bin/env node

// A shared parameter contract keeps global release fields on the root command
// and business-specific parameters on each subcommand.
//
// enableSharedOptions() makes the root options parseable on either side of the
// subcommand, gives the leaf action the effective merged values, and keeps the
// Global Options help section aligned with the parser.

import { Command } from 'commander';

const program = new Command('release');

program
  .enableSharedOptions()
  .option('--region <region>', 'target deployment region', 'cn-east')
  .option('--tier <tier>', 'release tier', 'standard')
  .configureHelp({ showGlobalOptions: true });

program
  .command('deploy')
  .option('--package <package>', 'release package or artifact')
  .action((options, command) => {
    console.log(
      JSON.stringify(
        {
          command: command.name(),
          region: options.region,
          tier: options.tier,
          package: options.package,
        },
        null,
        2,
      ),
    );
  });

program.parse();

// Try:
//   node examples/shared-options-contract.js deploy --region us-east --tier premium --package app.tgz
//   node examples/shared-options-contract.js --region us-east deploy --package app.tgz
//   node examples/shared-options-contract.js deploy --help
