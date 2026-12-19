module.exports = async function checkLog(response, expected) {
  if (!response.ok || !response.body) throw new Error(`Log stream returned HTTP ${response.status}`)
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let output = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) throw new Error(`Expected ${expected} in log stream: ${output}`)
      output = (output + decoder.decode(value, { stream: true })).slice(-30000)
      if (expected.test(output)) return
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}
