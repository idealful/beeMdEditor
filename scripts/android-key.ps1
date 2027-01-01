# Android 서명 키 만들기 (한 번만 실행)
#
# 목적: 항상 같은 키로 서명해야 새 APK가 이미 깔린 앱 위에 업데이트로 설치됨
# 실행: powershell -ExecutionPolicy Bypass -File scripts\android-key.ps1
# 준비: Git for Windows (안에 든 openssl을 씀)
# 결과: 사용자 폴더의 beeMdEditor-key에 키와 비밀번호 저장. GitHub에는 화면 안내대로 직접 붙여넣음
#
# 이 키를 잃어버리면 다시는 업데이트로 설치할 수 없으므로 beeMdEditor-key 폴더를 따로 백업할 것
$ErrorActionPreference = 'Stop'
$dir = Join-Path $HOME 'beeMdEditor-key'
$key = Join-Path $dir 'beeMdEditor.p12'
$passFile = Join-Path $dir 'password.txt'

if (Test-Path $key) {
    Write-Host "이미 만든 키를 그대로 씁니다: $key"
} else {
    $openssl = @("$env:ProgramFiles\Git\mingw64\bin\openssl.exe", "$env:ProgramFiles\Git\usr\bin\openssl.exe") |
        Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $openssl) { $openssl = (Get-Command openssl -ErrorAction SilentlyContinue).Source }
    if (-not $openssl) { throw 'openssl을 찾지 못했습니다. Git for Windows를 설치한 뒤 다시 실행해 주세요.' }

    New-Item -ItemType Directory -Force $dir | Out-Null
    $bytes = New-Object byte[] 24
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $env:BEE_KEY_PASSWORD = -join ($bytes | ForEach-Object { $_.ToString('x2') })
    $pem = Join-Path $dir 'temp-key.pem'
    $cert = Join-Path $dir 'temp-cert.pem'
    try {
        & $openssl req -x509 -newkey rsa:2048 -sha256 -days 10000 -nodes -subj '/O=beeMdEditor/CN=idealful' -keyout $pem -out $cert
        if ($LASTEXITCODE) { throw '키를 만들지 못했습니다.' }
        & $openssl pkcs12 -export -name beemdeditor -inkey $pem -in $cert -out $key -passout env:BEE_KEY_PASSWORD
        if ($LASTEXITCODE) { Remove-Item $key -ErrorAction SilentlyContinue; throw '키를 저장하지 못했습니다.' }
        [IO.File]::WriteAllText($passFile, $env:BEE_KEY_PASSWORD)
    } finally {
        Remove-Item $pem, $cert -ErrorAction SilentlyContinue # 암호가 걸리지 않은 중간 파일
        $env:BEE_KEY_PASSWORD = $null
    }
    Write-Host "키를 만들었습니다: $dir"
}

# 비밀값은 화면에 출력하지 않고 클립보드로만 옮김
Start-Process 'https://github.com/idealful/beeMdEditor/settings/secrets/actions/new'
Set-Clipboard -Value ([Convert]::ToBase64String([IO.File]::ReadAllBytes($key)))
Write-Host ''
Write-Host '[1/2] Name: ANDROID_KEY_BASE64'
Read-Host '      Secret 칸에 붙여넣고(Ctrl+V) Add secret을 누른 뒤, 여기서 Enter'
Start-Process 'https://github.com/idealful/beeMdEditor/settings/secrets/actions/new'
Set-Clipboard -Value ([IO.File]::ReadAllText($passFile))
Write-Host '[2/2] Name: ANDROID_KEY_PASSWORD'
Read-Host '      Secret 칸에 붙여넣고(Ctrl+V) Add secret을 누른 뒤, 여기서 Enter'
Set-Clipboard -Value ' '
Write-Host "끝났습니다. $dir 폴더를 안전한 곳에 백업해 두세요."
