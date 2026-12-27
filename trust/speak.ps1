# Step 2 of the trust test: Windows reads every line out loud, into one sound file for each line.
# Usage: powershell -File trust/speak.ps1 lines.json <folder>
param([string]$Lines, [string]$Folder)
Add-Type -AssemblyName System.Speech
New-Item -ItemType Directory -Force $Folder | Out-Null
$Folder = (Resolve-Path $Folder).Path
$all = [IO.File]::ReadAllText((Resolve-Path $Lines).Path, [Text.Encoding]::UTF8) | ConvertFrom-Json
$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
# 8000 samples a second is what an ordinary phone line carries.
$phone = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(8000, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
for ($i = 0; $i -lt $all.Count; $i++) {
  $speaker.SelectVoice("Microsoft $($all[$i].voice) Desktop")
  $speaker.Rate = $all[$i].speed
  $speaker.SetOutputToWaveFile((Join-Path $Folder "$i.wav"), $phone)
  $speaker.Speak($all[$i].say)
}
$speaker.Dispose()
Write-Output "Spoke $($all.Count) lines."
