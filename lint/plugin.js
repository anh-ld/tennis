// Local lint rules, enabled in bunfig.toml.
const DECLARES = ["const", "let"];
const STANDS_APART = ["function", "class"];

// Blank line around imports, declaration groups, functions, classes, multi-line blocks, and before return.
const blank_lines = {
  meta: {
    type: "layout",
    fixable: "whitespace",
    messages: { missing: "Expected a blank line before this statement." },
    schema: [],
  },
  create({ sourceCode, report }) {
    const first_word = (node) =>
      sourceCode.getFirstToken(node, {
        filter: ({ value }) => value !== "async",
      }).value;
    const is_import = ({ type }) => type === "ImportDeclaration";
    const declares = (node) => DECLARES.includes(first_word(node));

    // Also `t.step = () => { ... };`.
    function ends_in_block(node) {
      const last = sourceCode.getLastToken(node, {
        filter: ({ value }) => value !== ";",
      });

      if (node.loc.start.line === node.loc.end.line || last.value !== "}")
        return false;

      return ["BlockStatement", "SwitchStatement"].includes(
        sourceCode.getNodeByRangeIndex(last.range[0]).type,
      );
    }

    const stands_apart = (node) =>
      STANDS_APART.includes(first_word(node)) || ends_in_block(node);

    function needs_blank(prev, next) {
      if (
        stands_apart(prev) ||
        stands_apart(next) ||
        next.type === "ReturnStatement"
      )
        return true;
      if (is_import(prev)) return !is_import(next);

      return declares(prev) && !declares(next);
    }

    function check(statements) {
      statements.slice(1).forEach((next, i) => {
        const prev = statements[i];

        if (!needs_blank(prev, next)) return;
        const parts = [
          sourceCode.getLastToken(prev),
          ...sourceCode.getCommentsBefore(next),
          sourceCode.getFirstToken(next),
        ];

        if (
          parts.some(
            (part, k) =>
              k && part.loc.start.line - parts[k - 1].loc.end.line > 1,
          )
        )
          return;
        // End-of-line comments stay with their statement.
        const beside = parts.findLast(
          (part, k) =>
            k < parts.length - 1 &&
            part.loc.start.line === parts[0].loc.end.line,
        );

        report({
          node: next,
          messageId: "missing",
          fix: (fixer) =>
            fixer.insertTextAfter(
              beside,
              parts.at(-1).loc.start.line === beside.loc.end.line
                ? "\n\n"
                : "\n",
            ),
        });
      });
    }

    return {
      Program: ({ body }) => check(body),
      BlockStatement: ({ body }) => check(body),
      SwitchStatement: ({ cases }) => check(cases),
      SwitchCase: ({ consequent }) => check(consequent),
    };
  },
};

export default {
  meta: { name: "local" },
  rules: { "blank-lines": blank_lines },
};
