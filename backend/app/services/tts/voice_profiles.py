from dataclasses import dataclass
from typing import Dict, Optional


@dataclass(frozen=True)
class VoiceAcousticProfile:
    voice_id: str
    base_speed: float
    base_pitch_hz: int
    formant_pitch_factor: float  # < 1.0 deepens voice, > 1.0 brightens
    eq_filter: str
    default_emotion: str


VOICE_ACOUSTIC_PROFILES: Dict[str, VoiceAcousticProfile] = {
    "vexora-hi-rudra": VoiceAcousticProfile(
        voice_id="vexora-hi-rudra",
        base_speed=0.90,
        base_pitch_hz=-6,
        formant_pitch_factor=0.95,
        eq_filter="highpass=f=55,equalizer=f=95:t=q:w=1.1:g=4.5,equalizer=f=220:t=q:w=1.2:g=2.0,acompressor=threshold=-18dB:ratio=3:attack=10:release=120",
        default_emotion="documentary_deep",
    ),
    "vexora-hi-aarav": VoiceAcousticProfile(
        voice_id="vexora-hi-aarav",
        base_speed=1.08,
        base_pitch_hz=4,
        formant_pitch_factor=1.02,
        eq_filter="highpass=f=80,equalizer=f=2800:t=q:w=1.2:g=3.2,equalizer=f=120:t=q:w=1.0:g=1.5,acompressor=threshold=-16dB:ratio=3.5:attack=5:release=80",
        default_emotion="high_energy_viral",
    ),
    "vexora-hi-kabir": VoiceAcousticProfile(
        voice_id="vexora-hi-kabir",
        base_speed=0.88,
        base_pitch_hz=-8,
        formant_pitch_factor=0.94,
        eq_filter="highpass=f=60,lowpass=f=6800,equalizer=f=110:t=q:w=1.0:g=4.0,acompressor=threshold=-20dB:ratio=2.5:attack=15:release=150",
        default_emotion="intense_suspense",
    ),
    "vexora-hi-vikram": VoiceAcousticProfile(
        voice_id="vexora-hi-vikram",
        base_speed=1.02,
        base_pitch_hz=0,
        formant_pitch_factor=1.00,
        eq_filter="highpass=f=85,equalizer=f=2500:t=q:w=1.0:g=2.5,equalizer=f=180:t=q:w=1.2:g=1.5,acompressor=threshold=-16dB:ratio=4:attack=5:release=100",
        default_emotion="auto",
    ),
    "vexora-hi-dev": VoiceAcousticProfile(
        voice_id="vexora-hi-dev",
        base_speed=0.94,
        base_pitch_hz=-2,
        formant_pitch_factor=0.98,
        eq_filter="highpass=f=70,equalizer=f=320:t=q:w=1.2:g=2.5,equalizer=f=4500:t=q:w=1.5:g=-1.5,acompressor=threshold=-20dB:ratio=2.2:attack=20:release=160",
        default_emotion="calm_emotional",
    ),
    "vexora-hi-rohan": VoiceAcousticProfile(
        voice_id="vexora-hi-rohan",
        base_speed=1.10,
        base_pitch_hz=5,
        formant_pitch_factor=1.03,
        eq_filter="highpass=f=85,equalizer=f=3200:t=q:w=1.2:g=2.8,equalizer=f=150:t=q:w=1.0:g=1.2,acompressor=threshold=-16dB:ratio=3:attack=6:release=90",
        default_emotion="high_energy_viral",
    ),
    "vexora-hi-ananya": VoiceAcousticProfile(
        voice_id="vexora-hi-ananya",
        base_speed=0.96,
        base_pitch_hz=-2,
        formant_pitch_factor=0.99,
        eq_filter="highpass=f=80,equalizer=f=280:t=q:w=1.2:g=2.0,equalizer=f=3200:t=q:w=1.2:g=1.8,acompressor=threshold=-19dB:ratio=2.5:attack=12:release=130",
        default_emotion="calm_emotional",
    ),
    "vexora-hi-meera": VoiceAcousticProfile(
        voice_id="vexora-hi-meera",
        base_speed=1.06,
        base_pitch_hz=3,
        formant_pitch_factor=1.01,
        eq_filter="highpass=f=90,equalizer=f=2900:t=q:w=1.1:g=2.6,acompressor=threshold=-17dB:ratio=3.2:attack=6:release=90",
        default_emotion="high_energy_viral",
    ),
}


EMOTION_PRESETS: Dict[str, Dict[str, float]] = {
    "auto": {"speed_mult": 1.0, "pitch_delta": 0, "pause_mult": 1.0, "volume_db": 0.0},
    "documentary_deep": {"speed_mult": 0.93, "pitch_delta": -4, "pause_mult": 1.25, "volume_db": 1.0},
    "high_energy_viral": {"speed_mult": 1.08, "pitch_delta": 4, "pause_mult": 0.75, "volume_db": 1.5},
    "calm_emotional": {"speed_mult": 0.92, "pitch_delta": -2, "pause_mult": 1.2, "volume_db": -0.5},
    "intense_suspense": {"speed_mult": 0.88, "pitch_delta": -6, "pause_mult": 1.4, "volume_db": -1.0},
}


def get_voice_profile(voice_id: Optional[str]) -> Optional[VoiceAcousticProfile]:
    if not voice_id:
        return None
    return VOICE_ACOUSTIC_PROFILES.get(voice_id)
