// Windows' own voices: free, no key, no internet, and nothing leaves the PC. The twin of /usr/bin/say on a Mac, for
// agent/src/voice/winvoice.mjs. Which voices there are is up to Windows: Settings, Time & language, Speech.

use serde_json::{json, Value};
use std::path::Path;
use windows::core::HSTRING;
use windows::Media::SpeechSynthesis::{SpeechAppendedSilence, SpeechSynthesizer, VoiceGender, VoiceInformation};
use windows::Storage::Streams::DataReader;

/// Said on stderr when the voice asked for isn't there: winvoice.mjs looks for these words.
const NOT_FOUND: &str = "voice not found";

fn all() -> windows::core::Result<Vec<VoiceInformation>> {
    Ok(SpeechSynthesizer::AllVoices()?.into_iter().collect())
}

/// Every installed voice, and the one Windows itself uses.
pub fn voices() -> Value {
    let list = all().unwrap_or_default().iter().filter_map(|v| {
        Some(json!({
            "id": v.DisplayName().ok()?.to_string(),
            "lang": v.Language().ok()?.to_string(),
            "male": v.Gender().ok()? == VoiceGender::Male,
        }))
    }).collect::<Vec<_>>();
    let usual = SpeechSynthesizer::DefaultVoice().and_then(|v| v.DisplayName()).map(|n| n.to_string()).ok();
    json!({ "type": "voices", "voices": list, "usual": usual })
}

/// Speaks `text` into a WAV file, in the voice of that name ("": Windows' usual one).
pub fn to_file(text: &str, voice: &str, file: &Path) -> Result<(), String> {
    let wav = speak(text, voice)?;
    std::fs::write(file, wav).map_err(|e| e.to_string())
}

fn speak(text: &str, voice: &str) -> Result<Vec<u8>, String> {
    let said = |e: windows::core::Error| e.to_string();
    let synth = SpeechSynthesizer::new().map_err(said)?;
    if !voice.is_empty() {
        let found = all().map_err(said)?.into_iter().find(|v| v.DisplayName().is_ok_and(|n| n == voice));
        synth.SetVoice(&found.ok_or(NOT_FOUND)?).map_err(said)?;
    }
    // Each sentence is a file of its own, played back to back: the usual second of silence after each would be a gap.
    if let Ok(o) = synth.Options() {
        let _ = o.SetAppendedSilence(SpeechAppendedSilence::Min);
    }
    let stream = synth.SynthesizeTextToStreamAsync(&HSTRING::from(text)).and_then(|a| a.join()).map_err(said)?;
    let size = u32::try_from(stream.Size().map_err(said)?).map_err(|e| e.to_string())?;
    let reader = stream.GetInputStreamAt(0).and_then(|s| DataReader::CreateDataReader(&s)).map_err(said)?;
    reader.LoadAsync(size).and_then(|a| a.join()).map_err(said)?;
    let mut wav = vec![0u8; size as usize];
    reader.ReadBytes(&mut wav).map_err(said)?;
    Ok(wav)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_voice_that_is_not_there_says_so() {
        // A Windows without any speech service says something else; it never makes a file.
        assert!(speak("Hello.", "Nobody At All").is_err());
    }

    #[test]
    fn a_sentence_becomes_sound() {
        if voices()["voices"].as_array().is_none_or(|v| v.is_empty()) {
            return; // Windows Server and "N" editions can have no voices
        }
        let wav = speak("Hello. <b>Not</b> markup & fine.", "").unwrap();
        assert_eq!(&wav[..4], b"RIFF");
        assert!(wav.len() > 8000, "{} bytes", wav.len());
    }
}
