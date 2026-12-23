#!/bin/bash
# Builds the site into _site as GitHub Pages does (production, so with the analytics and error reporting scripts):
#   scripts/build.sh
# Uses Homebrew's ruby where there is one. The github-pages gems need a few gems newer Rubies no longer bundle, and
# Liquid 4 calls Object#tainted?, which Ruby 3.2 removed: both are added here through git-ignored files in scratch/.
set -eu
cd "$(dirname "$0")/.."
for ruby in /opt/homebrew/opt/ruby/bin /usr/local/opt/ruby/bin; do [ -d "$ruby" ] && PATH="$ruby:$PATH"; done
mkdir -p scratch
cat > scratch/Gemfile <<'GEMS'
eval_gemfile "../Gemfile"
%w[csv base64 bigdecimal logger ostruct].each { |name| gem name }
GEMS
cat > scratch/shim.rb <<'RUBY'
class Object
  def tainted? = false
  def taint = self
  def untaint = self
end
RUBY
export LANG=C.UTF-8 JEKYLL_ENV="${JEKYLL_ENV:-production}" BUNDLE_GEMFILE="$PWD/scratch/Gemfile" BUNDLE_PATH="$PWD/vendor/bundle"
bundle check >/dev/null 2>&1 || bundle install --quiet
RUBYOPT="-r$PWD/scratch/shim.rb" bundle exec jekyll build --quiet
echo "Built _site"
