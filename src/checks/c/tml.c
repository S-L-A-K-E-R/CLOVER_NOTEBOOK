#include "tml.h"
#include <stdio.h>
#include <string.h>

/* 96 ticks per beat at 120 beats per minute: a tempo, a violin and one note */
static const unsigned char midi[] = {
    'M', 'T', 'h', 'd', 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 'M', 'T', 'r', 'k', 0, 0, 0, 22,
    0, 0xFF, 0x51, 3, 0x07, 0xA1, 0x20, 0, 0xC0, 40, 0, 0x90, 60, 100, 96, 0x80, 60, 0, 0, 0xFF, 0x2F, 0};
typedef struct { int at; } Place;
static int read_midi(void *data, void *to, unsigned int size) {
    Place *place = (Place *)data;
    unsigned int left = sizeof midi - place->at;
    if (size > left) size = left;
    memcpy(to, midi + place->at, size);
    place->at += size;
    return size;
}
static int right(tml_message *first) {
    if (!first) return 0;
    tml_message *note = first;
    while (note && note->type != TML_NOTE_ON) note = note->next;
    tml_message *end = note ? note->next : 0;
    int fine = end && note->time == 0 && note->channel == 0 && note->key == 60 && note->velocity == 100 && end->type == TML_NOTE_OFF && end->time == 500;
    tml_free(first);
    return fine;
}

CHECK("tml_load_memory, tml_free, tml_message, TMLMessageType, TML_NOTE_ON, TML_NOTE_OFF") {
    return TML_NOTE_ON == (enum TMLMessageType)0x90 && right(tml_load_memory(midi, sizeof midi)) && !tml_load_memory("nothing", 7);
}
CHECK("tml_load_filename") {
    FILE *file = fopen("song.mid", "wb");
    fwrite(midi, 1, sizeof midi, file);
    fclose(file);
    return right(tml_load_filename("song.mid")) && !tml_load_filename("missing.mid");
}
CHECK("tml_load, tml_stream") {
    Place place = {0};
    struct tml_stream stream = {&place, read_midi};
    return right(tml_load(&stream));
}
CHECK("tml_load_tsf_stream") {
    Place place = {0};
    /* The start of TinySoundFont's stream has the same two members. */
    struct { void *data; int (*read)(void *, void *, unsigned int); } stream = {&place, read_midi};
    return right(tml_load_tsf_stream((struct tsf_stream *)&stream));
}
CHECK("tml_get_info") {
    int channels, programs, notes;
    unsigned int first, length;
    tml_get_info(tml_load_memory(midi, sizeof midi), &channels, &programs, &notes, &first, &length);
    return channels == 1 && programs == 1 && notes == 1 && first == 0 && length == 500;
}
CHECK("tml_get_tempo_value, TML_SET_TEMPO, TML_PROGRAM_CHANGE") {
    int tempo = 0, program = 0;
    for (tml_message *m = tml_load_memory(midi, sizeof midi); m; m = m->next) {
        if (m->type == TML_SET_TEMPO) tempo = tml_get_tempo_value(m);
        if (m->type == TML_PROGRAM_CHANGE) program = m->program;
    }
    return tempo == 500000 && program == 40;
}
CHECK("TML_KEY_PRESSURE, TML_CONTROL_CHANGE, TML_CHANNEL_PRESSURE, TML_PITCH_BEND, TMLController, TML_VOLUME_MSB, TML_PAN_MSB, TML_SUSTAIN_SWITCH, TML_ALL_NOTES_OFF") {
    enum TMLController volume = TML_VOLUME_MSB;
    return TML_KEY_PRESSURE == 0xA0 && TML_CONTROL_CHANGE == 0xB0 && TML_CHANNEL_PRESSURE == 0xD0 && TML_PITCH_BEND == 0xE0 && volume == 7 &&
           TML_PAN_MSB == 10 && TML_SUSTAIN_SWITCH == 64 && TML_ALL_NOTES_OFF == 123;
}
