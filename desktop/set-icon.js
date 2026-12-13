// After electron-builder packs the app: put the icon (build/icon.ico) and the name and version into Valanar VTT.exe.
// (electron-builder's own way runs rcedit, which needs Wine off Windows; resedit is plain JavaScript and works anywhere.)
const fs = require('fs'), path = require('path');
exports.default = async function (context) {
  if (context.electronPlatformName !== 'win32') return;
  const PE = await import('pe-library'), ResEdit = await import('resedit');
  const name = context.packager.appInfo.productFilename, version = context.packager.appInfo.version;
  const exePath = path.join(context.appOutDir, name + '.exe');
  const exe = PE.NtExecutable.from(fs.readFileSync(exePath));
  const res = PE.NtExecutableResource.from(exe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'build', 'icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groups.length ? groups[0].id : 1, groups.length ? groups[0].lang : 1033, ico.icons.map(i => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  if (vi) {
    const [a, b, c] = version.split('.').map(Number);
    vi.setFileVersion(a, b, c, 0, 1033); vi.setProductVersion(a, b, c, 0, 1033);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, { ProductName: 'Valanar VTT', FileDescription: 'Valanar VTT', CompanyName: 'Valanar VTT',
      ProductVersion: version, FileVersion: version, OriginalFilename: name + '.exe', InternalName: 'Valanar VTT' });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log('  • icon and version written into', name + '.exe');
};
