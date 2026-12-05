{
  description = "Honeycomb: no collection a person navigates holds more than six members";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { self, nixpkgs }:
    let
      inherit (nixpkgs) lib;
      system = "x86_64-linux";
      pkgs = nixpkgs.legacyPackages.${system};
      honeycomb = import ./nix { inherit lib; };
    in
    {
      # The model (nix/default.nix): the hexagon arithmetic, the keys, the
      # areas and the audit, with `comb` for counting a repository's
      # collections (nix/comb.nix).
      lib = honeycomb // {
        comb = import ./nix/comb.nix { inherit lib; };
      };

      packages.${system} = rec {
        honeycomb = pkgs.callPackage ./runtime/package.nix { };

        # The OpenCode plugin directory: server plugin, RPC contract, and the
        # desktop GUI built into gui-experimental.cjs, with this flake's
        # `honeycomb` store path baked in so nothing is needed on PATH.
        opencode-plugin = pkgs.buildNpmPackage {
          pname = "honeycomb-opencode-plugin";
          version = "0.1.0";
          src = lib.fileset.toSource {
            root = ./.;
            fileset = lib.fileset.unions [
              (lib.fileset.fileFilter (
                f: f.hasExt "ts" || f.hasExt "tsx" || f.hasExt "css"
              ) ./.opencode/plugins/honeycomb)
              ./.opencode/plugins/honeycomb/package.json
              ./opencode-gui/package.json
              ./opencode-gui/package-lock.json
              ./opencode-gui/vite.config.ts
              ./opencode-gui/tsconfig.json
              ./opencode-gui/env.d.ts
            ];
          };
          sourceRoot = "source/opencode-gui";
          npmDepsHash = "sha256-D4E1GFrheSjtf/tMNgDmF5/a4dlHvBhlltblqKJGcG8=";
          nativeBuildInputs = [ pkgs.bun ];
          preBuild = ''
            chmod -R u+w ..
            ln -s ../.opencode/plugins/honeycomb plugin
            npx tsc -p tsconfig.json
          '';
          postBuild = ''
            (cd ../.opencode/plugins/honeycomb && HOME=$TMPDIR bun test model.test.ts)
          '';
          installPhase = ''
            runHook preInstall
            mkdir -p $out
            cd ../.opencode/plugins/honeycomb
            cp index.ts runner.ts rpc.ts model.ts gui-experimental.cjs package.json $out/
            substituteInPlace $out/index.ts \
              --replace-fail 'const DEFAULT_COMMAND = "honeycomb"' \
                             'const DEFAULT_COMMAND = "${lib.getExe honeycomb}"'
            runHook postInstall
          '';
          meta.description = "OpenCode plugin for Honeycomb: its tools, repository comb, and seven-area flower in the desktop app";
        };

        default = honeycomb;
      };

      # The command built from the consumer's own package set.
      overlays.default = final: _: {
        honeycomb = final.callPackage ./runtime/package.nix { };
      };

      # The phone's hub (runtime/hub), on loopback; publishing it is the
      # host's.
      nixosModules = {
        hub = ./runtime/hub/module.nix;
        default = self.nixosModules.hub;
      };

      formatter.${system} = pkgs.nixfmt-tree;

      checks.${system} = {
        # The hexagon arithmetic behind the rule of six.
        tests =
          let
            tests = import ./nix/tests.nix { inherit lib; };
            failures = lib.runTests tests;
          in
          pkgs.writeText "honeycomb-tests" (
            assert lib.assertMsg (failures == [ ])
              "honeycomb-tests failed:\n${lib.generators.toPretty { } failures}";
            lib.concatMapStrings (test: "${test}\n") (builtins.attrNames tests)
          );

        # This repository keeps its own rule: nothing in it passes six.
        comb =
          let
            result = honeycomb.audit {
              comb = self.lib.comb.directories { root = ./.; };
              baseline = { };
            };
          in
          pkgs.writeText "honeycomb-comb" (
            assert lib.assertMsg (honeycomb.clean result) "honeycomb-comb failed:\n${honeycomb.report result}";
            "clean\n"
          );

        # `honeycomb sidebar`, `sessions`, `flower` and `hub apply` on a
        # fixture of Claude's sidebar, the hub on requests as Tailscale
        # Serve passes them on, `honeycomb-mcp` on a client's requests, and
        # `comb` and `prune` on a Git repository colocated with Jujutsu.
        runtime =
          pkgs.runCommand "honeycomb-runtime-check"
            {
              nativeBuildInputs = [
                pkgs.nushell
                pkgs.git
                pkgs.jujutsu
              ];
            }
            ''
              export HOME="$TMPDIR/home"
              mkdir -p "$HOME"
              ${pkgs.nushell}/bin/nu --no-config-file ${./runtime/tests.nu} ${./runtime/honeycomb.nu} ${pkgs.writeText "honeycomb-areas.json" (builtins.toJSON honeycomb.areas)} ${./runtime/hub/server.nu} ${lib.getExe pkgs.http-nu} --mcp ${./runtime/mcp.nu}
              touch "$out"
            '';

        package = self.packages.${system}.honeycomb;
        opencode-plugin = self.packages.${system}.opencode-plugin;
      };
    };
}
