# Better Nachtbahn, "Listen along" with the Spotify app: gives the sound of that one program (never of anything else on this PC) to the speech model of the mod.
# Windows offers this for single programs since version 10 2004. One line per half second: the time and 16000 samples per second. Nothing is kept. It ends with the game.
param([int]$Id = 0, [string]$App = 'Spotif*')
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
namespace Nb {
  [ComImport, Guid("72A22D78-CDE4-431D-B8CC-843A71199B6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IOperation { void GetActivateResult(out int result, [MarshalAs(UnmanagedType.IUnknown)] out object unit); }
  [ComImport, Guid("41D949AB-9862-444A-80F6-C261334DA5EB"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDone { void ActivateCompleted(IOperation op); }
  [ComImport, Guid("94EA2B94-E9CC-49E0-C0FF-EE64CA8F5B90"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAgile { }
  [ComImport, Guid("1CB9AD4C-DBFA-4C32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IClient {
    void Initialize(int mode, int flags, long buffer, long period, IntPtr format, IntPtr session);
    void GetBufferSize(out uint n); void GetStreamLatency(out long n); void GetCurrentPadding(out uint n);
    [PreserveSig] int IsFormatSupported(int mode, IntPtr format, out IntPtr near); void GetMixFormat(out IntPtr f);
    void GetDevicePeriod(out long a, out long b); void Start(); void Stop(); void Reset(); void SetEventHandle(IntPtr h);
    void GetService(ref Guid id, [MarshalAs(UnmanagedType.IUnknown)] out object o);
  }
  [ComImport, Guid("C8ADBD64-E71E-48A0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ICapture {
    [PreserveSig] int GetBuffer(out IntPtr data, out uint frames, out uint flags, out ulong pos, out ulong clock);
    [PreserveSig] int ReleaseBuffer(uint frames); [PreserveSig] int GetNextPacketSize(out uint frames);
  }
  class Done : IDone, IAgile { public ManualResetEvent E = new ManualResetEvent(false); public void ActivateCompleted(IOperation op) { E.Set(); } }
  public static class Ear {
    [DllImport("Mmdevapi.dll", ExactSpelling = true, PreserveSig = false)]
    static extern void ActivateAudioInterfaceAsync([MarshalAs(UnmanagedType.LPWStr)] string path, ref Guid id, IntPtr how, IDone done, out IOperation op);
    // lines of: milliseconds since 1970 at the end of the piece, then the samples as base64
    public static void Run(int pid, TextWriter to, Func<bool> stop) {
      IntPtr p = Marshal.AllocHGlobal(12), v = Marshal.AllocHGlobal(24), f = Marshal.AllocHGlobal(18);
      Marshal.WriteInt32(p, 0, 1); Marshal.WriteInt32(p, 4, pid); Marshal.WriteInt32(p, 8, 0); // the sound of this program and of its parts
      for (int i = 0; i < 24; i += 4) Marshal.WriteInt32(v, i, 0);
      Marshal.WriteInt16(v, 0, 65); Marshal.WriteInt32(v, 8, 12); Marshal.WriteIntPtr(v, 16, p);
      Marshal.WriteInt16(f, 0, 1); Marshal.WriteInt16(f, 2, 1); Marshal.WriteInt32(f, 4, 16000); Marshal.WriteInt32(f, 8, 32000); Marshal.WriteInt16(f, 12, 2); Marshal.WriteInt16(f, 14, 16); Marshal.WriteInt16(f, 16, 0);
      Guid c = typeof(IClient).GUID, k = typeof(ICapture).GUID; Done d = new Done(); IOperation op; int hr; object o;
      ActivateAudioInterfaceAsync("VAD\\Process_Loopback", ref c, v, d, out op);
      if (!d.E.WaitOne(5000)) throw new Exception("slow");
      op.GetActivateResult(out hr, out o); Marshal.ThrowExceptionForHR(hr);
      IClient a = (IClient)o; a.Initialize(0, unchecked((int)0x88020000), 2000000, 0, f, IntPtr.Zero);
      a.GetService(ref k, out o); ICapture r = (ICapture)o; a.Start();
      byte[] b = new byte[16000]; int n = 0; DateTime zero = new DateTime(1970, 1, 1);
      while (!stop()) {
        uint m, fl; IntPtr q; ulong x, y;
        while (r.GetNextPacketSize(out m) == 0 && m > 0 && r.GetBuffer(out q, out m, out fl, out x, out y) == 0) {
          int s = (int)m * 2, at = 0;
          while (at < s) {
            int w = Math.Min(s - at, b.Length - n);
            if ((fl & 2) != 0) Array.Clear(b, n, w); else Marshal.Copy(new IntPtr(q.ToInt64() + at), b, n, w);
            n += w; at += w;
            if (n == b.Length) { to.WriteLine(((long)(DateTime.UtcNow - zero).TotalMilliseconds) + " " + Convert.ToBase64String(b)); to.Flush(); n = 0; }
          }
          r.ReleaseBuffer(m);
        }
        Thread.Sleep(20);
      }
      a.Stop();
    }
  }
}
'@
# the first of the program's processes is the one that started the others
if (-not $Id) { $Id = (Get-Process -Name $App -ErrorAction Stop | Sort-Object StartTime | Select-Object -First 1).Id }
$next = (New-Object IO.StreamReader ([Console]::OpenStandardInput())).ReadLineAsync()
$out = New-Object IO.StreamWriter ([Console]::OpenStandardOutput())
[Nb.Ear]::Run($Id, $out, [Func[bool]] { $next.IsCompleted })
