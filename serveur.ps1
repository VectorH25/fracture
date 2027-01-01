# Petit serveur local pour jouer a FRACTURE : Dead Air (les navigateurs bloquent les modules JavaScript ouverts en double-clic).
$port = 8787
$racine = Split-Path -Parent $MyInvocation.MyCommand.Path
$types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.json'='application/json'; '.jpg'='image/jpeg'; '.jpeg'='image/jpeg'; '.png'='image/png'; '.webp'='image/webp'; '.mp3'='audio/mpeg'; '.ogg'='audio/ogg'; '.wav'='audio/wav'; '.css'='text/css'; '.svg'='image/svg+xml'; '.glb'='model/gltf-binary' }
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$port/")
$l.Start()
Start-Process "http://localhost:$port/index.html"
Write-Host "FRACTURE tourne sur http://localhost:$port/ - fermez cette fenetre pour arreter."
while ($l.IsListening) {
  $c = $l.GetContext()
  $chemin = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath.TrimStart('/'))
  if ($chemin -eq '') { $chemin = 'index.html' }
  $f = Join-Path $racine $chemin
  if ((Test-Path $f -PathType Leaf) -and ([IO.Path]::GetFullPath($f)).StartsWith($racine)) {
    $o = [IO.File]::ReadAllBytes($f); $e = [IO.Path]::GetExtension($f).ToLower()
    $c.Response.ContentType = $(if ($types[$e]) { $types[$e] } else { 'application/octet-stream' })
    $c.Response.OutputStream.Write($o, 0, $o.Length)
  } else { $c.Response.StatusCode = 404 }
  $c.Response.Close()
}
