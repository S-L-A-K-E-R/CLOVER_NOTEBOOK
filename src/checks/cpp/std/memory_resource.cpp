#include <memory_resource>
#include <vector>
using namespace std;

struct Counting : pmr::memory_resource {
    int asked = 0, open = 0;
    void *do_allocate(size_t size, size_t align) override { return asked++, open++, pmr::new_delete_resource()->allocate(size, align); }
    void do_deallocate(void *p, size_t size, size_t align) override { open--, pmr::new_delete_resource()->deallocate(p, size, align); }
    bool do_is_equal(const memory_resource &other) const noexcept override { return this == &other; }
};
CHECK("pmr::memory_resource, pmr::polymorphic_allocator, pmr::new_delete_resource") {
    Counting memory;
    {
        pmr::vector<int> a(&memory);
        for (int i = 0; i < 100; i++) a.push_back(whole(i));
        pmr::polymorphic_allocator<> room(&memory);
        int *one = room.new_object<int>(5);
        if (*one != 5) return 0;
        room.delete_object(one);
    }
    return memory.asked > 5 && !memory.open;
}
CHECK("pmr::monotonic_buffer_resource, pmr::null_memory_resource") {
    byte room[64];
    pmr::monotonic_buffer_resource pool(room, sizeof room, pmr::null_memory_resource());
    void *inside = pool.allocate(whole(16));
    try { (void)pool.allocate(100); } catch (const bad_alloc &) { return inside >= room && inside < room + 64; }
    return 0;
}
CHECK("pmr::unsynchronized_pool_resource, pmr::synchronized_pool_resource, pmr::pool_options") {
    Counting memory;
    {
        pmr::unsynchronized_pool_resource a(pmr::pool_options{16, 256}, &memory);
        pmr::synchronized_pool_resource b(&memory);
        for (int i = 0; i < 50; i++) a.deallocate(a.allocate(32), 32), b.deallocate(b.allocate(32), 32);
        if (a.options().largest_required_pool_block < 256 || memory.asked > 20) return 0;
    }
    return !memory.open;
}
CHECK("pmr::get_default_resource, pmr::set_default_resource") {
    Counting memory;
    auto *before = pmr::set_default_resource(&memory);
    { pmr::vector<int> a(whole(3)); }
    bool used = pmr::get_default_resource() == &memory;
    pmr::set_default_resource(before);
    return used && memory.asked == 1;
}
