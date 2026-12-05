import type { PreSignGuardReport } from './pre-sign-guard.ts'

function explorerTx(network: string, hash: string): string {
  return `https://${network === 'testnet' ? 'testnet.' : ''}explorer.nervos.org/transaction/${hash}`
}

/**
 * Format a CKB Upgrade Watch inspection payload (script, transaction, or address) as Markdown.
 */
export function buildMarkdownReport(
  report: Record<string, any>,
  guardReport: PreSignGuardReport | null,
  lang: 'en' | 'vi' = 'en',
): string {
  const network = String(report?.network ?? 'mainnet')
  const lines: string[] = []
  const vi = lang === 'vi'

  lines.push(`# CKB Upgrade Watch Report (${network})`)
  lines.push('')
  lines.push(`- **Generated at:** ${new Date().toISOString()}`)
  lines.push(`- **Lookup kind:** \`${String(report?.kind ?? 'unknown')}\``)

  if (guardReport) {
    lines.push(`- **CCC Pre-Sign Guard (${guardReport.policy}):** \`${guardReport.overall_level}\` — ${vi ? guardReport.headline_vi : guardReport.headline_en}`)
    lines.push(`- **Connector action:** ${vi ? guardReport.connector_note_vi : guardReport.connector_note_en}`)
  }
  lines.push('')

  if (report?.kind === 'script') {
    lines.push('## Script Reference')
    lines.push('')
    lines.push('| Field | Value |')
    lines.push('| --- | --- |')
    lines.push(`| Code Hash | \`${report.script?.code_hash}\` |`)
    lines.push(`| Hash Type | \`${report.script?.hash_type}\` |`)
    lines.push(`| Args | \`${report.script?.args || '0x'}\` |`)
    if (report.known_script) lines.push(`| Known Script | **${report.known_script.label}** (\`${report.known_script.id}\`) |`)
    if (report.vm_info) lines.push(`| CKB-VM | ${report.vm_info.vm_version} |`)
    if (typeof report.current_binary_bytes === 'number') {
      lines.push(`| Binary Size | ${(report.current_binary_bytes / 1024).toFixed(2)} KB (${report.current_binary_bytes} bytes) |`)
    }
    if (report.published_binary?.matched) {
      lines.push(`| Published Binary | ${report.published_binary.release_label} |`)
    }
    lines.push('')

    if (report.code_cell) {
      const op = report.code_cell.out_point
      lines.push('## Live Code Cell & Upgrade Authority')
      lines.push('')
      lines.push(`- **OutPoint:** [\`${op.tx_hash}:${Number(BigInt(op.index ?? '0x0'))}\`](${explorerTx(network, op.tx_hash)})`)
      lines.push(`- **Created at block:** \`${report.code_cell.block_number}\``)
      lines.push(`- **Cell Lock:** \`${report.code_cell.lock?.code_hash}\` (\`${report.code_cell.lock?.hash_type}\`)`)
      lines.push(`- **Lock Authority:** ${vi ? report.code_cell.lock_details?.summary_vi ?? report.code_cell.lock_assessment : report.code_cell.lock_details?.summary_en ?? report.code_cell.lock_assessment}`)
      lines.push('')
    }

    const versions: any[] = Array.isArray(report.history?.versions) ? report.history.versions : []
    if (versions.length > 0) {
      lines.push(`## Verified Replacement History (${versions.length} version${versions.length === 1 ? '' : 's'})`)
      lines.push('')
      lines.push('| # | Block | Data Hash | Size | Transaction |')
      lines.push('| --- | --- | --- | --- | --- |')
      versions.forEach((v, idx) => {
        const size = typeof v.data_bytes === 'number' ? `${v.data_bytes} B` : '—'
        lines.push(`| ${idx + 1} | \`${v.block_number}\` | \`${v.data_hash}\` | ${size} | [Explorer](${explorerTx(network, v.transaction_hash)}) |`)
      })
      lines.push('')
    }
  } else if (report?.kind === 'transaction') {
    lines.push('## Transaction Inspection')
    lines.push('')
    lines.push(`- **Tx Hash:** [\`${report.tx_hash}\`](${explorerTx(network, report.tx_hash)})`)
    lines.push(`- **Status:** \`${report.tx_status}\` (Block \`${report.block_number ?? 'pending'}\`)`)
    lines.push(`- **Counts:** ${report.input_count} inputs · ${report.output_count} outputs · ${report.cell_dep_count} cell_deps`)
    lines.push('')
    const scripts: any[] = Array.isArray(report.scripts) ? report.scripts : []
    if (scripts.length > 0) {
      lines.push('| Role | Script | Hash Type | Cells | Known |')
      lines.push('| --- | --- | --- | --- | --- |')
      for (const s of scripts) {
        lines.push(`| \`${s.role}\` | \`${s.script?.code_hash}\` | \`${s.script?.hash_type}\` | ${s.cell_count} | ${s.known_script?.label ?? 'Custom'} |`)
      }
      lines.push('')
    }
  } else if (report?.kind === 'address') {
    lines.push('## Address Snapshot')
    lines.push('')
    lines.push(`- **Address:** \`${report.address}\``)
    lines.push(`- **Lock:** \`${report.lock?.code_hash}\` (\`${report.lock?.hash_type}\`)`)
    lines.push(`- **Live cells returned:** ${report.returned_cell_count}${report.truncated ? ' (capped at 500)' : ''}`)
    lines.push(`- **Indexer block:** \`${report.block?.number ?? 'unknown'}\``)
    lines.push('')
    const scripts: any[] = Array.isArray(report.scripts) ? report.scripts : []
    if (scripts.length > 0) {
      lines.push('| Type Script | Hash Type | Cells | Known |')
      lines.push('| --- | --- | --- | --- |')
      for (const s of scripts) {
        lines.push(`| \`${s.script?.code_hash}\` | \`${s.script?.hash_type}\` | ${s.cell_count} | ${s.known_script?.label ?? 'Custom'} |`)
      }
      lines.push('')
    }
  }

  lines.push('> Read-only on-chain evidence generated by CKB Upgrade Watch. Bounded lookup limits apply; not a formal security audit.')
  return lines.join('\n')
}
