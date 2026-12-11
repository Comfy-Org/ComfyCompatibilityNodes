use strict;
use warnings;
use JSON::PP;
my ($WT, $BASE, $HEAD) = @ARGV;
open(STDERR, '>', '/dev/null');
sub count {
  my ($rev, $path) = @_;
  open(my $fh, '-|', 'git', '-C', $WT, 'show', "$rev:$path") or return undef;
  my $txt = do { local $/; <$fh> }; close $fh;
  return undef if $? != 0 || !defined $txt;
  $txt =~ s{^\s*//.*$}{}mg;
  my $j = eval { JSON::PP->new->relaxed->decode($txt) };
  return 'unparsed' unless defined $j;
  my $n = 0;
  my $walk; $walk = sub { my $v = shift; if (ref $v eq 'HASH') { if (exists $v->{count} && !ref $v->{count}) { $n += $v->{count}; return } $walk->($_) for values %$v } elsif (ref $v eq 'ARRAY') { $n += @$v } };
  $walk->($j);
  return $n;
}
my @files = qw(oxlint-suppressions.json eslint-suppressions.json tools/expected-failures/baseline.json .fallow-baselines/dead-code.json .fallow-baselines/dupes.json .fallow-baselines/health.json);
for my $p (@files) {
  my ($a, $b) = (count($BASE, $p), count($HEAD, $p));
  next unless defined $a || defined $b;
  $a //= 0; $b //= 0;
  my $grew = ($a =~ /^\d+$/ && $b =~ /^\d+$/ && $b > $a) ? 'GREW' : (($a eq $b) ? 'same' : 'changed');
  print "G8\t$p\t$grew\tbase $a, head $b\n";
}
