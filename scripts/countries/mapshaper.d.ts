declare module 'mapshaper' {
  const mapshaper: {
    /** Runs mapshaper commands on in-memory inputs and resolves with the output files by name. */
    applyCommands(
      commands: string,
      input: Record<string, unknown>,
    ): Promise<Record<string, string | Uint8Array>>
  }
  export default mapshaper
}
