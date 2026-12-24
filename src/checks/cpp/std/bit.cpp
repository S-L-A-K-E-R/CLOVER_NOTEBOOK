#include <bit>
using namespace std;

CHECK("popcount, has_single_bit, bit_ceil, bit_floor, bit_width") {
    unsigned a = whole(0b10110);
    return popcount(a) == 3 && !has_single_bit(a) && has_single_bit(8u) && bit_ceil(a) == 32 && bit_floor(a) == 16 && bit_width(a) == 5;
}
CHECK("countl_zero, countl_one, countr_zero, countr_one, rotl, rotr") {
    unsigned char a = whole(0b11000111);
    return countl_zero((unsigned short)a) == 8 && countl_one(a) == 2 && countr_zero((unsigned)whole(8)) == 3 && countr_one(a) == 3 && rotl(a, 4) == 0b01111100 && rotr(a, 1) == 0b11100011;
}
CHECK("bit_cast, byteswap, endian") {
    return bit_cast<unsigned>(numf(1)) == 0x3f800000 && byteswap((unsigned)whole(0x01020304)) == 0x04030201 && endian::native == endian::little;
}
