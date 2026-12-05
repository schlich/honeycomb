{
  pkgs,
  lib,
  ...
}:
let
  honeycomb = pkgs.callPackage ./runtime/package.nix { };
  areasJson = pkgs.writeText "honeycomb-areas.json" (
    builtins.toJSON (import ./nix { inherit lib; }).areas
  );
in
{
  packages = [
    honeycomb
    pkgs.nushell
    pkgs.http-nu
    pkgs.git
    pkgs.jujutsu
    pkgs.nodejs
    pkgs.bun
    pkgs.nixfmt-tree
  ];

  scripts = {
    check-runtime = {
      description = "Run Honeycomb's Nushell runtime and MCP test suite";
      exec = ''
        tmp=$(mktemp -d)
        trap 'rm -rf "$tmp"' EXIT
        export HOME="$tmp/home"
        mkdir -p "$HOME"
        nu --no-config-file runtime/tests.nu \
          runtime/honeycomb.nu \
          ${areasJson} \
          runtime/hub/server.nu \
          ${lib.getExe pkgs.http-nu} \
          --mcp runtime/mcp.nu
      '';
    };

    build-plugins = {
      description = "Typecheck, build, and test both OpenCode GUI plugins";
      exec = ''
        set -euo pipefail
        npm --prefix opencode-gui run typecheck
        npm --prefix opencode-gui run build
        (cd .opencode/plugins/honeycomb && bun test model.test.ts)
        npm --prefix opencode-http-nu run typecheck
        npm --prefix opencode-http-nu run build
        npm --prefix opencode-http-nu test
      '';
    };

    preview-http-nu = {
      description = "Serve the example opencode-http-nu Honeycomb panel with hot reload";
      exec = ''
        exec http-nu --datastar --watch "''${1:-127.0.0.1:8791}" opencode-http-nu/example/honeycomb.nu
      '';
    };

    preview-hub = {
      description = "Serve the Honeycomb phone hub on loopback";
      exec = ''
        exec http-nu --watch "''${1:-127.0.0.1:8790}" runtime/hub/server.nu
      '';
    };
  };

  processes.http-nu-panel.exec = "http-nu --datastar --watch 127.0.0.1:8791 opencode-http-nu/example/honeycomb.nu";
}
