use strict;
use warnings;
my ($WT, $HEAD, $API_DIRS, $TEST_ERE) = @ARGV;
my @API = map { "$_/" } split ' ', $API_DIRS;
my (%added, @order, $cur);
while (my $l = <STDIN>) {
  if ($l =~ m{^\+\+\+ (?:b/)?(.*)$}) { $cur = $1; $cur = undef if $cur eq '/dev/null'; if (defined $cur && !exists $added{$cur}) { $added{$cur} = {}; push @order, $cur } next }
  if ($l =~ /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/ && defined $cur) { my ($s, $n) = ($1, defined $2 ? $2 : 1); $added{$cur}{$_} = 1 for $s .. $s + $n - 1 }
}
sub show { my ($f) = @_; open(my $fh, '-|', 'git', '-C', $WT, 'show', "$HEAD:$f") or return; local $/; my $s = <$fh>; close $fh; return $? == 0 ? $s : undef }
sub in_api { my $f = shift; return scalar grep { index($f, $_) == 0 } @API }
my $CODE_RE = qr/\.(?:ts|tsx|mts|cts|js|mjs|cjs|vue)$/;
my $TEST_RE = qr{$TEST_ERE};
my $HOST_SEAM = qr{^src/(?:workbench/extensions/agent|lib/litegraph)/};
my %KW = map { $_ => 1 } qw(abstract as async await break case catch class const continue debugger declare default delete do else enum export extends false finally for from function get if implements import in infer instanceof interface is keyof let new null of private protected public readonly return satisfies set static super switch this throw true try type typeof undefined unique var void while with yield);
my %REGEX_KW = map { $_ => 1 } qw(return typeof case do else in of new delete void throw yield await);
my %NOT_CALLEE = map { $_ => 1 } qw(if for while switch return typeof new await catch function);
my $DECL = qr/^(?:export|interface|type|class|abstract|function|async|const|let|var|enum|declare|namespace)\b/;
my $LABEL_CODE = qr/\b(?:Ben|Alex|Christian|Austin|Jerry|Claude|Codex|Copilot|ChatGPT|GPT-?\d|Cursor|CodeRabbit|MrSeek)\b|\bround[ -]?\d+\b|\b(?:Q|H|E|D|F|M|R|T)\d{1,2}\b|\bOp \d+\b|(?<![\w'"])#\d{4,}\b|\bPR ?#?\d{3,}\b|\b[A-Z]{2,}-\d{2,}\b/;
my $LABEL_DOC = qr/\b(?:Ben|Jerry|Claude|Codex|Copilot|ChatGPT|Cursor|CodeRabbit|MrSeek)\b|\bround[ -]?\d+\b|\b(?:OP|ALEX|CK)-?\d{2}\b|\bOp \d+\b|\b(?:Ben|Alex|Christian) [A-Z]{1,2}\d+\b/;
my $ID_TYPES = qr/(?:NodeId|DocumentUid|WidgetId|PendingNodeId|GroupId|SlotId|LinkId)/;
my (%exports, %win, %copywin);
sub out { my ($chk, $f, $ln, $kind, $txt) = @_; $txt //= ''; $txt =~ s/\s+/ /g; $txt =~ s/^ //; print "$chk\t$f:$ln\t$kind\t" . substr($txt, 0, 160) . "\n" }
sub lex {
  my ($src) = @_;
  my (@code, @cmts) = ('');
  my ($st, $ln, $i, $n, $depth, $prevsig, $lastword) = ('code', 0, 0, length $src, 0, '', '');
  my (@tpl, $cstart, $ctype, $ctext);
  while ($i < $n) {
    my $c = substr($src, $i, 1);
    my $d = $i + 1 < $n ? substr($src, $i + 1, 1) : '';
    if ($c eq "\n") {
      if ($st eq 'line') { push @cmts, { type => $ctype, start => $cstart, end => $ln, text => $ctext }; $st = 'code' }
      elsif ($st eq 'block') { $ctext .= "\n" }
      $ln++; push @code, ''; $i++; next;
    }
    if ($st eq 'code') {
      if ($c eq '/' && $d eq '/') { ($st, $cstart, $ctype, $ctext) = ('line', $ln, 'line', '//'); $i += 2; next }
      if ($c eq '/' && $d eq '*') {
        my $e = substr($src, $i + 2, 1) // ''; my $e2 = substr($src, $i + 3, 1) // '';
        ($st, $cstart, $ctype, $ctext) = ('block', $ln, ($e eq '*' && $e2 ne '/') ? 'jsdoc' : 'block', '/*'); $i += 2; next;
      }
      if ($c eq "'") { $st = 'sq'; $code[$ln] .= "'"; $i++; next }
      if ($c eq '"') { $st = 'dq'; $code[$ln] .= '"'; $i++; next }
      if ($c eq '`') { $st = 'tpl'; $code[$ln] .= '`'; $i++; next }
      if ($c eq '/' && ($prevsig eq '' || $prevsig =~ m{[(,=:\[!&|?{};+\-*%<>~^]} || $REGEX_KW{$lastword})) { $st = 'regex'; $code[$ln] .= '/R/'; $i++; next }
      if ($c eq '{') { $depth++ }
      if ($c eq '}') {
        if (@tpl && $tpl[-1] == $depth) { pop @tpl; $depth--; $st = 'tpl'; $code[$ln] .= '}'; $i++; next }
        $depth--;
      }
      if ($c =~ /[\w\$]/) {
        my $j = $i; $j++ while $j < $n && substr($src, $j, 1) =~ /[\w\$]/;
        my $w = substr($src, $i, $j - $i); $code[$ln] .= $w; $lastword = $w; $prevsig = substr($w, -1); $i = $j; next;
      }
      $code[$ln] .= $c;
      if ($c =~ /\S/) { $prevsig = $c; $lastword = '' }
      $i++; next;
    }
    if ($st eq 'line') { $ctext .= $c; $i++; next }
    if ($st eq 'block') {
      if ($c eq '*' && $d eq '/') { $ctext .= '*/'; push @cmts, { type => $ctype, start => $cstart, end => $ln, text => $ctext }; $st = 'code'; $i += 2; next }
      $ctext .= $c; $i++; next;
    }
    if ($st eq 'sq' || $st eq 'dq') {
      if ($c eq '\\') { $i += 2; next }
      if (($st eq 'sq' && $c eq "'") || ($st eq 'dq' && $c eq '"')) { $code[$ln] .= $c; $st = 'code'; $prevsig = 'S'; $lastword = ''; }
      $i++; next;
    }
    if ($st eq 'tpl') {
      if ($c eq '\\') { $i += 2; next }
      if ($c eq '`') { $code[$ln] .= '`'; $st = 'code'; $prevsig = 'S'; $lastword = ''; $i++; next }
      if ($c eq '$' && $d eq '{') { $depth++; push @tpl, $depth; $code[$ln] .= '${'; $st = 'code'; $prevsig = '{'; $i += 2; next }
      $i++; next;
    }
    if ($st eq 'regex') {
      if ($c eq '\\') { $i += 2; next }
      if ($c eq '[') { $st = 'rclass' }
      elsif ($c eq '/') { $st = 'code'; $prevsig = 'S'; $i++; $i++ while $i < $n && substr($src, $i, 1) =~ /[a-z]/; next }
      $i++; next;
    }
    if ($st eq 'rclass') { if ($c eq '\\') { $i += 2; next } $st = 'regex' if $c eq ']'; $i++; next }
  }
  push @cmts, { type => $ctype, start => $cstart, end => $ln, text => $ctext } if $st eq 'line' || $st eq 'block';
  return (\@code, \@cmts);
}
sub is_directive { my $t = shift; return $t =~ m{^\s*/[/*]\s*(?:eslint-|oxlint-|\@ts-|fallow-ignore|\@vitest-environment|\@vite-ignore|#__PURE__|\@__PURE__|webpackChunkName|istanbul |c8 |v8 |oxfmt-ignore|knip-ignore)} || $t =~ m{^///\s*<reference} || $t =~ m{^#!} }
sub params { my $p = shift; return join ',', map { my $x = $_; $x =~ s/[:=?].*//s; $x =~ s/\s//g; $x } grep { /\S/ } split /,/, $p }
sub args { my $p = shift; return join ',', map { my $x = $_; $x =~ s/\s//g; $x } grep { /\S/ } split /,/, $p }
sub exact_windows {
  my ($lines, $keep) = @_;
  my @t = map { my $x = $lines->[$_] // ''; $x =~ s/^\s+|\s+$//g; [$_, $x] } grep { ($lines->[$_] // '') =~ /\S/ && $keep->($_) } 0 .. $#$lines;
  my @w;
  for my $s (0 .. $#t - 5) {
    my @x = map { $t[$_][1] } $s .. $s + 5;
    next if (grep { length($_) >= 10 && !/^(?:import|export \{|\}|\)|\]|return\b)/ } @x) < 5;
    push @w, [join("\n", @x), $t[$s][0] + 1];
  }
  return @w;
}

for my $f (@order) {
  if ($f =~ /\.md$/) {
    my $src = show($f); next unless defined $src;
    my @raw = split /\n/, $src, -1;
    for my $k (0 .. $#raw) { out('C13', $f, $k + 1, 'doc', $raw[$k]) if $added{$f}{$k + 1} && $raw[$k] =~ $LABEL_DOC }
    next;
  }
  next unless $f =~ $CODE_RE;
  my $kind = $f =~ $TEST_RE ? 'test' : 'prod';
  my $src = show($f); next unless defined $src;
  my $add = $added{$f};
  my @raw = split /\n/, $src, -1;
  my $isAdded = sub { $add->{$_[0] + 1} };
  my $lexsrc = $src;
  if ($f =~ /\.vue$/) {
    my ($inScript, $inTpl, $masked) = (0, 0, '');
    for my $k (0 .. $#raw) {
      my $L = $raw[$k];
      if ($L =~ /^<script\b/) { $inScript = 1; $masked .= "\n"; next }
      if ($L =~ m{^</script>}) { $inScript = 0; $masked .= "\n"; next }
      if ($inScript) { $masked .= "$L\n"; next }
      $masked .= "\n";
      next unless $add->{$k + 1};
      out('C1', $f, $k + 1, $kind, $L) if $L =~ /<!--/;
      if ($L =~ /^<template\b/) { $inTpl = 1 } elsif ($L =~ m{^</template>}) { $inTpl = 0 }
      if ($inTpl) {
        my $t = $L; $t =~ s/\{\{.*?\}\}//g; $t =~ s/[\w:@.#-]+="[^"]*"//g; $t =~ s/<[^>]*>//g; $t =~ s/^\s*<[\w-]+//; $t =~ s{/?>\s*$}{};
        out('C20', $f, $k + 1, $kind, $L) if $t =~ /[A-Za-z]{2,}\s+[A-Za-z]{2,}/ && $L !~ /^\s*[:@#]?[\w.-]+=/ && $L !~ /^\s*v-/;
        out('C20', $f, $k + 1, $kind, $L) if $L =~ /\s(?:label|title|placeholder|aria-label|tooltip|header)="[A-Z][^"]*"/;
      }
    }
    $lexsrc = $masked;
  }
  my ($codeR, $cmtR) = lex($lexsrc);
  my @code = @$codeR;
  my $api = in_api($f);
  my $seam = $f =~ $HOST_SEAM;

  for my $c (@$cmtR) {
    my $isNew = grep { $isAdded->($_) } $c->{start} .. $c->{end};
    my ($t, $ln) = ($c->{text}, $c->{start} + 1);
    if (!$isNew) {
      next if $c->{type} eq 'jsdoc' || is_directive($t);
      my ($lo, $hi) = ($c->{start} - 20, $c->{end} + 20);
      out('C33', $f, $ln, $kind, $t) if grep { $isAdded->($_) } $lo .. $hi;
      next;
    }
    out('C3', $f, $ln, $kind, $t) if $t =~ /\@ts-(?:ignore|nocheck|expect-error)/;
    out('C4', $f, $ln, $kind, $t) if $t =~ /(?:eslint|oxlint)-disable|fallow-ignore|knip-ignore/;
    out('C8', $f, $ln, $kind, $t) if $t =~ /\b(?:TODO|FIXME|HACK|XXX)\b/;
    out('C13', $f, $ln, $kind, $t) if $t =~ $LABEL_CODE;
    next if is_directive($t);
    if ($c->{type} ne 'jsdoc') { out('C1', $f, $ln, $kind, $t); next }
    my @body = grep { /\S/ } map { my $x = $_; $x =~ s{^\s*/\*\*}{}; $x =~ s{\*/\s*$}{}; $x =~ s{^\s*\*}{}; $x } split /\n/, $t;
    out('C1.jsdoc-long', $f, $ln, $kind, scalar(@body) . " lines: $body[0]") if @body > 2;
    my $nx = $c->{end} + 1; $nx++ while $nx <= $#code && $code[$nx] !~ /\S/;
    my $next = $nx <= $#code ? $code[$nx] : '';
    my $exported = $next =~ /^\s*export\b/;
    if (!$exported && $next =~ /^\s+\S/) {
      my $p = $c->{start} - 1;
      while ($p >= 0) { last if $code[$p] =~ $DECL || $code[$p] =~ /^\}/; $p-- }
      $exported = $p >= 0 && $code[$p] =~ /^export\b/;
    }
    out('C1.jsdoc-not-export', $f, $ln, $kind, $next) unless $exported;
  }

  for my $i (0 .. $#code) {
    my $L = $code[$i];
    next unless $isAdded->($i) && $L =~ /\S/;
    my ($ln, $rawL) = ($i + 1, $raw[$i] // '');
    if ($L =~ /:\s*any\b|\bas\s+any\b|<any>|\bas\s+unknown\s+as\b/) { out('C2', $f, $ln, $kind, $rawL) }
    elsif ($L =~ /[<,(]\s*any\s*[,>)\]]|\bany\[\]/) { out('C2', $f, $ln, $kind, $rawL) }
    out('C5', $f, $ln, $kind, $rawL) if $L =~ /[\w\$)\]]!(?!=)(?=[.)\];,}]|\s+as\b|\s*$)/;
    out('C6', $f, $ln, $kind, $rawL) if $kind eq 'prod' && $L =~ /\bthrow\b|Promise\.reject\(/;
    out('C7', $f, $ln, $kind, $rawL) if $kind eq 'prod' && $L =~ /\b(?:setTimeout|setInterval|requestAnimationFrame|requestIdleCallback|queueMicrotask|nextTick|sleep)\s*\(|\b\w*_MS\s*=|\bPromise\.resolve\(\)\.then\b/;
    if ($kind eq 'prod' && $L =~ /\bconsole\.(\w+)|\bdebugger\b/) { out(defined $1 && $1 =~ /^(?:warn|error)$/ ? 'C8.warn' : 'C8', $f, $ln, $kind, $rawL) }
    out('C10', $f, $ln, $kind, $rawL) if $L =~ /\b(?:LGraphNode|LGraph|LGraphCanvas|Subgraph)\.prototype\.[\w\$]+\s*=|declare\s+module\s+['"][^'"]*litegraph/;
    if ($L =~ /^(\s*)(?:export\s+)?const\s+[\w\$]+\s*(:[^=]+)?=\s*(?:async\s+)?(?:function\b|(?:<[^>]*>\s*)?\([^()]*(?:\([^()]*\)[^()]*)*\)\s*(?::\s*[^=]+?)?=>|[\w\$]+\s*=>|\(\s*$)/) {
      my $typed = $2; my $ok = 1;
      if ($L =~ /\(\s*$/) { $ok = 0; for my $k ($i + 1 .. ($i + 12 < $#code ? $i + 12 : $#code)) { if ($code[$k] =~ /\)\s*(?::\s*[^=]+?)?=>/) { $ok = 1; last } last if $code[$k] =~ /^\s*\)\s*$|^\S/ } }
      out($typed ? 'C11.typed' : 'C11', $f, $ln, $kind, $rawL) if $ok;
    }
    out('C20', $f, $ln, $kind, $rawL) if $kind eq 'prod' && $f !~ /\.vue$/ && $rawL =~ /\b(?:label|title|summary|detail|tooltip|placeholder|header)\s*:\s*'[A-Z][^']*\s[^']*'/;
    out('C13', $f, $ln, $kind, $rawL) if $rawL =~ /['"`][^'"`]*(?:\b(?:Ben|Alex|Christian|Claude|Codex|GPT)\b|[(\s]#\d{4,}\b|\bPR #?\d{4,})[^'"`]*['"`]/;
    out('C27', $f, $ln, $kind, $rawL) if $kind eq 'prod' && $L =~ /\bas\s+$ID_TYPES\b/;
    if ($kind eq 'prod' && !$seam) {
      out('C35', $f, $ln, $kind, $rawL) if $rawL =~ /from\s+['"]yjs['"]|\bY\.(?:Doc|Map|Array)\b|\bapplyUpdate\b|\bupdate_b64\b|\@comfyorg\/comfy-multi-player|\@\/workbench\/extensions\/agent\//;
      out('C36', $f, $ln, $kind, $rawL) if $rawL =~ /\b(?:withGraphIntentSource|withGraphIntentSourceForRootGraph|emitGraphIntent|emitNodeFieldWrite|onGraphIntent|onGraphRestored|emitGraphRestored|registerDocBoundRootGraphProbe)\b|'agent-remote'/;
    }
    if ($kind eq 'prod' && $api) {
      out('C38', $f, $ln, $kind, $rawL) if $L =~ /\.id\s*=(?!=)|\blast_node_id\s*=(?!=)|\blastNodeId\s*=(?!=)|\b(?:mintNodeId|observeNodeId)\s*\(/;
      out('C40', $f, $ln, $kind, $rawL) if $L =~ /\.flags\.(?:collapsed|pinned)\s*=(?!=)|\.widgets_values\s*=(?!=)|\.properties(?:\[[^\]]+\]|\.[\w\$]+)\s*=(?!=)|\b(?:nodeDataStore|linkStore|widgetValueStore|layoutStore|use(?:NodeData|Link|WidgetValue)Store)\b/;
    }
    if ($kind eq 'prod' && $L =~ /^export\s+(?:declare\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|class|abstract\s+class|interface|type|enum)\s+([\w\$]+)/) { $exports{"$f\t$1"} = $ln }
    if ($kind eq 'prod' && $L =~ /^export\s+(?:type\s+)?\{([^}]*)\}/) { for my $nm (split /,/, $1) { $nm =~ s/^\s*type\s+//; $nm =~ s/.*\bas\s+//; $nm =~ s/\s//g; $exports{"$f\t$nm"} = $ln if $nm =~ /^[\w\$]+$/ } }
    if ($kind eq 'test') {
      out('T5', $f, $ln, $kind, $rawL) if $L =~ /\b(?:it|test|describe|bench|suite)\.(?:skip|only|todo)\b|^\s*(?:xit|xtest|xdescribe|fit|fdescribe)\s*\(|\.(?:skipIf|runIf)\s*\(/;
      out('T5.fails', $f, $ln, $kind, $rawL) if $L =~ /\b(?:it|test)\.fails\b|\btest\.fail\s*\(/;
      out('T7', $f, $ln, $kind, $rawL) if $L =~ /\b(?:sleep|delay|wait)\s*\(\s*\d|\bsetTimeout\s*\(|waitForTimeout\s*\(/;
      out('T7.fake-timers', $f, $ln, $kind, $rawL) if $L =~ /\bvi\.(?:useFakeTimers|advanceTimersByTime(?:Async)?|advanceTimersToNextTimer|runAllTimers|runOnlyPendingTimers)\b/;
      if ($L !~ /^\s*(?:import\b|export\b.*\bfrom\b|[\w\$]+\s+as\s+[\w\$]+,?\s*$)/ && $L =~ /\bas\s+(?!const\b)[\w\$\{\(\[<]|:\s*any\b|<any>/) { out('T8', $f, $ln, $kind, $rawL) }
      if ($rawL =~ /vi\.mock\(\s*(?:import\(\s*)?['"]([^'"]+)['"]/) {
        (my $p = $1) =~ s{.*/}{}; $p =~ s/\.(?:ts|vue|js)$//;
        (my $subj = $f) =~ s{.*/}{}; $subj =~ s/\.(?:test|spec)\.(?:ts|tsx|mts|js)$//;
        out($p eq $subj ? 'T6' : 'T6.mock', $f, $ln, $kind, $rawL);
      }
      out('T6.remote', $f, $ln, $kind, $rawL) if $rawL =~ /withGraphIntentSource(?:ForRootGraph)?\s*\(\s*['"]agent-remote['"]/;
    }
  }

  for my $i (0 .. $#code) {
    next unless $isAdded->($i);
    my ($name, $prm);
    if ($code[$i] =~ /^\s*(?:export\s+)?(?:async\s+)?function\s+([\w\$]+)\s*(?:<[^>]*>)?\s*\(([^()]*)\)\s*(?::\s*[^{]+)?\{\s*$/) { ($name, $prm) = ($1, $2) }
    elsif ($code[$i] =~ /^\s+(?:async\s+)?([\w\$]+)\s*(?:<[^>]*>)?\s*\(([^()]*)\)\s*(?::\s*[^{]+)?\{\s*$/ && !$NOT_CALLEE{$1}) { ($name, $prm) = ($1, $2) }
    if (defined $name) {
      my @b; my $k = $i + 1;
      while ($k <= $#code && @b < 3) { push @b, $code[$k] if $code[$k] =~ /\S/; last if $code[$k] =~ /^\s*\}\s*[,;]?\s*$/; $k++ }
      if (@b == 2 && $b[1] =~ /^\s*\}\s*[,;]?\s*$/ && $b[0] =~ /^\s*(?:return\s+)?(?:await\s+)?([\w\$][\w\$.]*)\s*(?:<[^>]*>)?\((.*)\)\s*;?\s*$/ && !$NOT_CALLEE{$1}) {
        out(params($prm) eq args($2) ? 'C12.alias' : 'C12', $f, $i + 1, $kind, "$name -> $1($2)");
      }
    }
    if ($code[$i] =~ /^\s*(?:export\s+)?const\s+([\w\$]+)\s*=\s*(?:async\s+)?\(([^()]*)\)\s*(?::\s*[^=]+?)?=>\s*([\w\$][\w\$.]*)\((.*)\)\s*$/ && !$NOT_CALLEE{$3}) {
      out(params($2) eq args($4) ? 'C12.alias' : 'C12', $f, $i + 1, $kind, "$1 -> $3($4)");
    }
  }

  if ($f =~ m{(?:^|/)index\.(?:ts|js|mts)$}) {
    my @c = grep { /\S/ } @code;
    out('C9', $f, 1, $kind, 'index file holds only imports and re-exports') if @c && !grep { !/^\s*(?:export\s+(?:type\s+)?(?:\*|\{[^}]*\})(?:\s+as\s+\w+)?\s+from\b|import\b|\}|[\w\$,\s]+$)/ } @c;
  }
  if ($f =~ m{^src/lib/litegraph/src/(?:LGraphNode|LGraph|LGraphCanvas|subgraph/Subgraph)\.ts$}) {
    for my $i (0 .. $#code) {
      next unless $isAdded->($i);
      out('C10', $f, $i + 1, $kind, $raw[$i]) if $code[$i] =~ /^  (?:(?:static|readonly|private|protected|public|override|declare|async|get|set)\s+)*[#\w\$]+\s*[(:=?!<]/ && $code[$i] !~ /^\s+(?:if|for|while|switch|return|const|let)\b/;
    }
  }

  my @norm;
  for my $i (0 .. $#code) {
    next unless $isAdded->($i) && $code[$i] =~ /\S/;
    my $x = $code[$i]; $x =~ s/^\s+|\s+$//g;
    $x =~ s/(?<![.\w\$])([A-Za-z_\$][\w\$]*)/$KW{$1} ? $1 : 'I'/ge; $x =~ s/\b\d+(?:\.\d+)?\b/N/g; $x =~ s/\s+/ /g;
    push @norm, [$i + 1, $x];
  }
  for my $s (0 .. $#norm - 5) {
    next unless $norm[$s + 5][0] - $norm[$s][0] <= 8;
    my @w = map { $norm[$_][1] } $s .. $s + 5;
    next if (grep { length($_) >= 10 && !/^(?:import|export \{)/ } @w) < 5;
    next if (grep { /^(?:readonly )?I\??: / } @w) >= 4;
    push @{$win{join "\n", @w}}, [$f, $norm[$s][0], $kind];
  }
  if ($api && $kind eq 'prod') { push @{$copywin{$_->[0]}}, [$f, $_->[1]] for exact_windows(\@code, $isAdded) }

  if ($kind eq 'test') {
    my $all = join "\n", @code;
    for my $fam (qw(toHaveBeenCalled toHaveBeenCalledWith toContain toHaveProperty toBeInTheDocument toBeVisible toContainEqual toMatchObject)) {
      my @neg = grep { $isAdded->($_) && $code[$_] =~ /\.not\.$fam\(/ } 0 .. $#code;
      next unless @neg;
      my $pos = () = $all =~ /(?<!\.not)\.$fam\(/g;
      if ($fam eq 'toHaveBeenCalled') { $pos += () = $all =~ /\.toHaveBeenCalled(?:Times\(\s*[1-9]|Once\(|With\(|ExactlyOnceWith\(|ExactlyOnce\()|\.toHaveBeen(?:Nth|Last)CalledWith\(/g }
      out('T2', $f, $neg[0] + 1, $kind, scalar(@neg) . " x .not.$fam with no positive .$fam in the file") unless $pos;
    }
    for my $i (0 .. $#code) {
      next unless $isAdded->($i) && $code[$i] =~ /^\s*(?:it|test)(?:\.\w+)*\s*\(/;
      my ($dep, $seen, $exp, $nt, $go) = (0, 0, 0, 0, 0);
      for my $k ($i .. $#code) {
        my $x = $code[$k];
        if (!$go) { if ($x =~ /(?:=>|\bfunction\b[^{]*)\s*\{(.*)$/) { $go = 1; $x = '{' . $1 } else { last if $k > $i + 40; next } }
        $exp += () = $x =~ /\bexpect(?:\.soft)?\s*\(|\bexpect\.assertions|\bassert[A-Z.(]/g;
        $nt += () = $x =~ /\.not\.toThrow\(/g;
        for my $ch (split //, $x) { if ($ch eq '{') { $dep++; $seen = 1 } elsif ($ch eq '}') { $dep-- } }
        last if $seen && $dep <= 0;
      }
      out('T5', $f, $i + 1, $kind, "only assertion is not.toThrow: $raw[$i]") if $exp == 1 && $nt == 1;
    }
  }
}

if (%copywin) {
  my @files = grep { /\.(?:ts|vue)$/ && !/$TEST_RE/ && in_api($_) } split /\n/, `git -C '$WT' ls-tree -r --name-only '$HEAD'`;
  my %seen;
  for my $f (@files) {
    my $src = show($f); next unless defined $src;
    my $add = $added{$f} // {};
    my ($codeR) = lex($src);
    for my $w (exact_windows($codeR, sub { !$add->{$_[0] + 1} })) {
      next unless $copywin{$w->[0]};
      for my $hit (@{$copywin{$w->[0]}}) { out('C25', $hit->[0], $hit->[1], 'prod', "repeats $f:$w->[1]") unless $seen{"$hit->[0]:$hit->[1]"}++ }
    }
  }
}

my %seenGroup;
for my $key (keys %win) {
  my @L = @{$win{$key}};
  next if @L < 2;
  my @far = ($L[0]); for my $x (@L[1 .. $#L]) { push @far, $x unless grep { $_->[0] eq $x->[0] && abs($_->[1] - $x->[1]) < 6 } @far }
  next if @far < 2;
  my $sig = join ' ', map { "$_->[0]:" . int($_->[1] / 12) } @far;
  next if $seenGroup{$sig}++;
  my $kind = (grep { $_->[2] eq 'prod' } @far) ? 'prod' : 'test';
  print "C15\t$far[0][0]:$far[0][1]\t$kind\t" . join(' ', map { "$_->[0]:$_->[1]" } @far[1 .. $#far]) . "\n";
}
for my $k (sort keys %exports) { my ($f, $nm) = split /\t/, $k; print "EXPORT\t$f:$exports{$k}\tprod\t$nm\n" }
