use strict;
use warnings;
my ($WT, $HEAD, $TMP) = @ARGV;
my (%want, @exp);
while (<STDIN>) { chomp; my @c = split /\t/; next unless $c[0] eq 'EXPORT'; my ($f) = $c[1] =~ /^(.*):\d+$/; push @exp, [$f, $c[3], $c[1]]; $want{$c[3]} = 1 }
exit 0 unless @exp;
my @files = grep { /\.(?:ts|tsx|mts|vue|js|mjs|md)$/ } split /\n/, `git -C '$WT' ls-tree -r --name-only '$HEAD'`;
open(my $o, '>', $TMP) or die; print $o map { "$HEAD:$_\n" } @files; close $o;
open(my $b, '-|', "git -C '$WT' cat-file --batch < '$TMP'") or die;
my (%uses, %docs, $i);
while (my $hdr = <$b>) {
  my (undef, undef, $size) = split ' ', $hdr; my $buf = '';
  read($b, $buf, $size) if defined $size; <$b>;
  my $f = $files[$i++]; my %seen;
  my $isDoc = $f =~ /\.md$/;
  while ($buf =~ /([A-Za-z_\$][\w\$]*)/g) { next unless $want{$1}; next if $seen{$1}++; my $nm = $1; if ($isDoc) { push @{$docs{$nm}}, $f } else { push @{$uses{$nm}}, $f } }
}
close $b;
for my $e (@exp) {
  my ($f, $n, $loc) = @$e; (my $base = $f) =~ s/\.(?:ts|tsx|mts|vue|js)$//;
  my @d = @{$docs{$n} // []};
  print "W2\t$loc\tprod\t$n is named in " . join(' ', @d[0 .. ($#d < 4 ? $#d : 4)]) . (@d > 5 ? ' ...' : '') . "\n" if @d && length($n) > 3;
  my @other = grep { $_ ne $f && index($_, "$base.test.") != 0 && index($_, "$base.spec.") != 0 } @{$uses{$n} // []};
  my @prod = grep { !/\.(?:test|spec)\.|__tests__|^browser_tests\// } @other;
  my @own = grep { index($_, "$base.test.") == 0 || index($_, "$base.spec.") == 0 } @{$uses{$n} // []};
  next if @prod;
  print "C14\t$loc\tprod\t$n" . ((@other || @own) ? ' (used only by tests)' : ' (no user)') . "\n";
}
