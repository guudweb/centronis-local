const os = require('os')

function getLocalIPs() {
  const interfaces = os.networkInterfaces()
  const ips = []
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.internal || iface.family !== 'IPv4') continue
      ips.push({ name, address: iface.address })
    }
  }
  return ips
}

module.exports = { getLocalIPs }
