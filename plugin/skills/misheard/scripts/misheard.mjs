import { parseArgs } from 'node:util';
import { serve, VERSION } from './mcp.mjs';
import { checkCalls, explainCall,          } from './tool.mjs';

const HELP = `Misheard ${VERSION}. Finds words that an AI phone agent misheard.

  check <file or folder>          Check the calls, and save misheard-fixes.md next to them
  explain <file or folder> <id>   Show one call, and the reason for each decision
  mcp                             Start the MCP server, for an AI agent to use

Options, each can be used more than once:
  --word <name>                   A name this business uses
  --column <ours>=<theirs>        When the file has other column names, like transcript=conversation
  --answer "<id>: <answer>"       An answer to a question from an earlier run
  --save-to <file.md>             Where to save the fixes (once)
`;

/** "Power = Powai: Yes" and "transcript=conversation" */
function halves(text        , at        )                   {
  const i = text.lastIndexOf(at);
  if (i < 1) throw new Error(`"${text}" needs a "${at}" in it.`);
  return [text.slice(0, i).trim(), text.slice(i + at.length).trim()];
}

async function main(args          ) {
  const { values, positionals: [command, path, id] } = parseArgs({
    args, allowPositionals: true,
    options: { word: { type: 'string', multiple: true }, column: { type: 'string', multiple: true }, answer: { type: 'string', multiple: true }, 'save-to': { type: 'string' }, help: { type: 'boolean' } },
  });
  if (command === 'mcp') return serve(process.stdin, process.stdout);
  if (values.help || !command) return console.log(HELP);
  const ask      = {
    path, words: values.word, save_to: values['save-to'],
    columns: Object.fromEntries((values.column ?? []).map(c => halves(c, '='))),
    answers: values.answer?.map(a => halves(a, ':')).map(([id, answer]) => ({ id, answer })),
  };
  if (command === 'check') console.log(checkCalls(ask));
  else if (command === 'explain' && id) console.log(explainCall({ ...ask, id }));
  else throw new Error(HELP);
}

main(process.argv.slice(2)).catch((e         ) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
