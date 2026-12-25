// The time zones of <chrono>, linked into the C++ programs that use them. The
// C++ library has the headers for it, but is built without this part, because a
// browser has no files with the database. So the database is in here, in the
// form that its makers publish: https://data.iana.org/time-zones/tz-how-to.html.
// How rules become times follows their own program, zic.
#include <algorithm>
#include <chrono>
#include <cstdlib>
#include <forward_list>
#include <map>
#include <memory>
#include <string>
#include <string_view>
#include <vector>

// Replaced by scripts/modern-sysroot.mjs with libraries/tzdata/tzdata.zi.
static const char database[] = TZDATA;

_LIBCPP_BEGIN_NAMESPACE_STD
_LIBCPP_BEGIN_EXPLICIT_ABI_ANNOTATIONS
namespace chrono {
namespace {

using Text = string_view;
constexpr long long dayLength = 86400;

// "at" counts in one of these.
enum class Clock { wall, standard, universal };
struct Moment {
  long long time = 0; // without the offset of the clock
  Clock clock = Clock::wall;
};
// A day of a year, such as the last Sunday of March at 2:00.
struct Date {
  unsigned month = 1;
  enum { fixed, last, from, upTo } kind = fixed;
  unsigned weekday = 0, number = 1;
  long long time = 0;
  Clock clock = Clock::wall;

  Moment in(long long year) const;
};
struct Rule {
  long long first, last; // the years
  Date date;
  long long save;
  Text letters;
};
constexpr long long forever = 1LL << 40;

struct Line {
  long long offset;
  Text rules; // empty for none
  long long save = 0;
  Text format;
  bool ends = false;
  long long year = 0;
  Moment until;
};

long long daysOf(long long year, unsigned month, unsigned day) {
  year -= month <= 2;
  const long long era = (year >= 0 ? year : year - 399) / 400;
  const long long inEra = year - era * 400;
  const long long inYear = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1;
  return era * 146097 + inEra * 365 + inEra / 4 - inEra / 100 + inYear - 719468;
}
unsigned weekdayOf(long long days) { return unsigned(((days + 4) % 7 + 7) % 7); }

Moment Date::in(long long year) const {
  long long days;
  if (kind == last) {
    days = (month == 12 ? daysOf(year + 1, 1, 1) : daysOf(year, month + 1, 1)) - 1;
    days -= (weekdayOf(days) + 7 - weekday) % 7;
  } else {
    days = daysOf(year, month, number);
    if (kind == from) days += (weekday + 7 - weekdayOf(days)) % 7;
    if (kind == upTo) days -= (weekdayOf(days) + 7 - weekday) % 7;
  }
  return {days * dayLength + time, clock};
}

Text word(Text &line) {
  const size_t start = min(line.find_first_not_of(' '), line.size());
  const size_t end = min(line.find(' ', start), line.size());
  const Text found = line.substr(start, end - start);
  line.remove_prefix(end);
  return found;
}
long long number(Text text) {
  long long value = 0;
  for (char c : text) value = value * 10 + (c - '0');
  return value;
}
// 2, 2:30, 2:30:15 or -1, in seconds.
long long duration(Text text) {
  const bool negative = text.starts_with('-');
  if (negative) text.remove_prefix(1);
  long long value = 0;
  for (long long unit = 3600; unit && !text.empty(); unit /= 60) {
    const size_t end = min(text.find(':'), text.size());
    value += number(text.substr(0, end)) * unit;
    text.remove_prefix(min(end + 1, text.size()));
  }
  return negative ? -value : value;
}
// Names can be cut as long as they are clear.
unsigned find(Text text, initializer_list<Text> names) {
  unsigned at = 0;
  for (Text name : names) {
    if (name.starts_with(text)) return at;
    ++at;
  }
  return 0;
}
unsigned monthOf(Text text) {
  return find(text, {"January", "February", "March", "April", "May", "June", "July",
                     "August", "September", "October", "November", "December"}) + 1;
}
unsigned weekdayOf(Text text) {
  return find(text, {"Sunday", "Monday", "Tuesday", "Wednesday", "Thursday",
                     "Friday", "Saturday"});
}
// The month, day and time of a rule or of the end of a line.
Date dateIn(Text &line) {
  Date date;
  if (const Text month = word(line); !month.empty()) date.month = monthOf(month);
  if (const Text days = word(line); !days.empty()) {
    if (days.starts_with("last")) {
      date.kind = Date::last;
      date.weekday = weekdayOf(days.substr(4));
    } else if (const size_t at = days.find('='); at != Text::npos) {
      date.kind = days[at - 1] == '>' ? Date::from : Date::upTo;
      date.weekday = weekdayOf(days.substr(0, at - 1));
      date.number = unsigned(number(days.substr(at + 1)));
    } else
      date.number = unsigned(number(days));
  }
  if (Text time = word(line); !time.empty()) {
    const char clock = time.back();
    if (clock == 's') date.clock = Clock::standard;
    if (clock == 'u' || clock == 'g' || clock == 'z') date.clock = Clock::universal;
    if (clock > '9') time.remove_suffix(1);
    date.time = duration(time);
  }
  return date;
}

struct Database {
  map<Text, vector<Rule>> rules;
  map<Text, vector<Line>> zones;
  vector<pair<Text, Text>> links; // the name, and the zone that it means
  string version;
};
Line lineIn(Text &text) {
  Line line;
  line.offset = duration(word(text));
  const Text rules = word(text);
  // A fixed amount, the name of rules, or "-" for neither.
  if (rules.find_first_not_of("-:0123456789") != Text::npos)
    line.rules = rules;
  else
    line.save = duration(rules);
  line.format = word(text);
  if (const Text year = word(text); !year.empty()) {
    line.ends = true;
    line.year = number(year);
    line.until = dateIn(text).in(line.year);
  }
  return line;
}
Database read() {
  Database result;
  Text rest(database, sizeof database - 1);
  vector<Line> *zone = nullptr;
  while (!rest.empty()) {
    const size_t end = min(rest.find('\n'), rest.size());
    Text line = rest.substr(0, end);
    rest.remove_prefix(min(end + 1, rest.size()));
    if (line.starts_with("# version ")) result.version = line.substr(10);
    if (line.empty() || line[0] == '#') continue;
    if (line[0] == 'R') {
      word(line);
      const Text name = word(line);
      Rule rule;
      rule.first = number(word(line));
      const Text last = word(line);
      rule.last = last.starts_with('o') ? rule.first : last.starts_with('m') ? forever : number(last);
      word(line);
      rule.date = dateIn(line);
      rule.save = duration(word(line));
      rule.letters = word(line);
      if (rule.letters == "-") rule.letters = {};
      result.rules[name].push_back(rule);
    } else if (line[0] == 'L') {
      word(line);
      const Text target = word(line);
      result.links.emplace_back(word(line), target);
    } else {
      if (line[0] == 'Z') {
        word(line);
        zone = &result.zones[word(line)];
      }
      zone->push_back(lineIn(line));
    }
  }
  return result;
}
const Database &data() {
  static const Database all = read();
  return all;
}

string abbreviation(const Line &line, Text letters, long long save) {
  if (const size_t slash = line.format.find('/'); slash != Text::npos)
    return string(save ? line.format.substr(slash + 1) : line.format.substr(0, slash));
  const size_t at = line.format.find('%');
  if (at == Text::npos) return string(line.format);
  string inserted(letters);
  if (line.format[at + 1] == 'z') {
    const long long offset = line.offset + save;
    inserted = offset < 0 ? "-" : "+";
    const long long size = offset < 0 ? -offset : offset;
    const auto add = [&](long long value) {
      inserted += char('0' + value / 10);
      inserted += char('0' + value % 10);
    };
    add(size / 3600);
    if (size % 3600) add(size / 60 % 60);
    if (size % 60) add(size % 60);
  }
  return string(line.format.substr(0, at)) + inserted + string(line.format.substr(at + 2));
}

// From when on something applies.
struct Period {
  long long begin, offset, save;
  string name;
};
constexpr long long beginning = sys_seconds::min().time_since_epoch().count();
constexpr long long ending = sys_seconds::max().time_since_epoch().count();
// Rules without an end repeat every 400 years, like the calendar. All others
// have ended before the first of these years.
constexpr long long repeats = 2100, cycle = 146097 * dayLength;

// Everything until the start of year `limit`.
vector<Period> periodsOf(const vector<Line> &lines, long long limit) {
  vector<Period> result;
  const auto add = [&](long long begin, long long offset, long long save, string name) {
    // A line can begin with a rule that applies an hour later, only because its
    // own clock differs. Like zic, leave out that hour, which nobody lived by.
    if (const size_t count = result.size();
        count > 1 && begin + result[count - 1].offset <=
                         result[count - 1].begin + result[count - 2].offset) {
      begin = result.back().begin;
      result.pop_back();
    }
    if (!result.empty()) {
      const Period &last = result.back();
      if (last.offset == offset && last.save == save && last.name == name) return;
    }
    result.push_back({begin, offset, save, std::move(name)});
  };
  long long start = beginning;
  for (const Line &line : lines) {
    long long save = line.save;
    const auto timeOf = [&](const Moment &moment) {
      return moment.time - (moment.clock == Clock::universal ? 0 : line.offset) -
             (moment.clock == Clock::wall ? save : 0);
    };
    if (line.rules.empty()) {
      add(start, line.offset + save, save, abbreviation(line, {}, save));
    } else {
      const vector<Rule> &rules = data().rules.find(line.rules)->second;
      save = 0;
      // Which rule applies at the start is the last one before it. Without one
      // it is standard time, with the letters of the first such rule.
      bool started = false;
      Text letters;
      long long firstYear = forever;
      const Rule *standard = nullptr;
      for (const Rule &rule : rules) {
        firstYear = min(firstYear, rule.first);
        if (!rule.save && (!standard || rule.first < standard->first ||
                           (rule.first == standard->first &&
                            rule.date.month < standard->date.month)))
          standard = &rule;
      }
      if (standard) letters = standard->letters;
      const auto begin = [&] {
        if (!started) add(start, line.offset + save, save, abbreviation(line, letters, save));
        started = true;
      };
      for (long long year = firstYear; year < limit && !(line.ends && year > line.year); ++year) {
        vector<pair<long long, const Rule *>> due;
        for (const Rule &rule : rules)
          if (rule.first <= year && year <= rule.last)
            due.emplace_back(0, &rule);
        bool over = false;
        while (!due.empty()) {
          // Each change moves the clock that the next one is given in.
          for (auto &[time, rule] : due) time = timeOf(rule->date.in(year));
          const auto next = ranges::min_element(due, {}, &pair<long long, const Rule *>::first);
          const auto [time, rule] = *next;
          due.erase(next);
          if (line.ends && time >= timeOf(line.until)) {
            over = true;
            break;
          }
          if (time > start) begin();
          save = rule->save;
          letters = rule->letters;
          if (time > start)
            add(time, line.offset + save, save, abbreviation(line, letters, save));
        }
        if (over) break;
      }
      begin();
    }
    if (line.ends) start = timeOf(line.until);
  }
  return result;
}

// Adds without leaving what a time can hold.
long long shifted(long long time, long long by) {
  long long result;
  if (time == beginning || time == ending) return time;
  if (__builtin_add_overflow(time, by, &result)) return by < 0 ? beginning : ending;
  return result;
}

} // namespace

class time_zone::__impl {
public:
  __impl(Text name, const vector<Line> &lines) : name(name), lines(&lines) {}

  sys_info at(long long time) const {
    long long cycles = 0;
    const long long first = daysOf(repeats, 1, 1) * dayLength;
    const Line &last = lines->back();
    const bool endless =
        !last.rules.empty() &&
        ranges::any_of(data().rules.find(last.rules)->second,
                       [](const Rule &rule) { return rule.last == forever; });
    if (periods.empty()) periods = periodsOf(*lines, repeats + 1);
    if (endless && time >= first) {
      if (!repeated) {
        periods = periodsOf(*lines, repeats + 402);
        repeated = true;
      }
      cycles = (time - first) / cycle;
      time -= cycles * cycle;
    }
    auto next = ranges::upper_bound(periods, time, {}, &Period::begin);
    const Period &found = *(next - 1);
    const long long shift = cycles * cycle;
    return {sys_seconds(seconds(shifted(found.begin, shift))),
            sys_seconds(seconds(next == periods.end() ? ending : shifted(next->begin, shift))),
            seconds(found.offset), duration_cast<minutes>(seconds(found.save)), found.name};
  }

  const string name;

private:
  const vector<Line> *lines;
  mutable vector<Period> periods;
  mutable bool repeated = false;
};

time_zone time_zone::__create(unique_ptr<__impl> &&p) {
  time_zone zone;
  zone.__impl_ = std::move(p);
  return zone;
}
time_zone::~time_zone() = default;
string_view time_zone::__name() const noexcept { return __impl_->name; }
sys_info time_zone::__get_info(sys_seconds time) const {
  return __impl_->at(time.time_since_epoch().count());
}
local_info time_zone::__get_info(local_seconds time) const {
  const long long local = time.time_since_epoch().count();
  const auto beginOf = [](const sys_info &info) {
    return shifted(info.begin.time_since_epoch().count(), info.offset.count());
  };
  const auto endOf = [](const sys_info &info) {
    return shifted(info.end.time_since_epoch().count(), info.offset.count());
  };
  // No clock is more than a day away from universal time.
  sys_info info = __impl_->at(shifted(local, -dayLength));
  while (endOf(info) <= local && info.end != sys_seconds::max()) {
    const sys_info next = __impl_->at(info.end.time_since_epoch().count());
    if (local < beginOf(next)) return {local_info::nonexistent, info, next};
    info = next;
  }
  if (info.end != sys_seconds::max()) {
    const sys_info next = __impl_->at(info.end.time_since_epoch().count());
    if (beginOf(next) <= local) return {local_info::ambiguous, info, next};
  }
  return {local_info::unique, info, {}};
}

class tzdb_list::__impl {
public:
  __impl() {
    tzdb &all = list.emplace_front();
    all.version = data().version;
    // Both are in order, because programs and the headers search in them.
    for (const auto &[name, lines] : data().zones)
      all.zones.push_back(time_zone::__create(make_unique<time_zone::__impl>(name, lines)));
    for (const auto &[name, target] : data().links)
      all.links.emplace_back(__private_constructor_tag{}, name, target);
    ranges::sort(all.links);
    // The days that ended with one second more. There were no others so far, and
    // from 2035 on there will be none.
    for (const auto [year, month] : initializer_list<pair<int, unsigned>>{
             {1972, 7}, {1973, 1}, {1974, 1}, {1975, 1}, {1976, 1}, {1977, 1}, {1978, 1},
             {1979, 1}, {1980, 1}, {1981, 7}, {1982, 7}, {1983, 7}, {1985, 7}, {1988, 1},
             {1990, 1}, {1991, 1}, {1992, 7}, {1993, 7}, {1994, 7}, {1996, 1}, {1997, 7},
             {1999, 1}, {2006, 1}, {2009, 1}, {2012, 7}, {2015, 7}, {2017, 1}})
      all.leap_seconds.emplace_back(__private_constructor_tag{},
                                    sys_seconds(seconds(daysOf(year, month, 1) * dayLength)), 1s);
  }
  forward_list<tzdb> list;
};

const time_zone *tzdb::__current_zone() const {
  // Set by execute.ts. A browser that hides where it is says nothing, or
  // something of its own.
  const char *name = getenv("TZ");
  const time_zone *zone = name ? __locate_zone(name) : nullptr;
  return zone ? zone : locate_zone("Etc/UTC");
}

tzdb_list::~tzdb_list() { delete __impl_; }
const tzdb &tzdb_list::__front() const noexcept { return __impl_->list.front(); }
tzdb_list::const_iterator tzdb_list::__erase_after(const_iterator place) {
  return __impl_->list.erase_after(place);
}
tzdb_list::const_iterator tzdb_list::__begin() const noexcept { return __impl_->list.begin(); }
tzdb_list::const_iterator tzdb_list::__end() const noexcept { return __impl_->list.end(); }
tzdb_list::const_iterator tzdb_list::__cbegin() const noexcept { return __impl_->list.cbegin(); }
tzdb_list::const_iterator tzdb_list::__cend() const noexcept { return __impl_->list.cend(); }

tzdb_list &get_tzdb_list() {
  // Never destroyed, because destructors of the program can still ask for it.
  static tzdb_list *const all = new tzdb_list(new tzdb_list::__impl);
  return *all;
}
// The database is a part of the program, so there is never a newer one.
const tzdb &reload_tzdb() { return get_tzdb(); }
string remote_version() { return get_tzdb().version; }

nonexistent_local_time::~nonexistent_local_time() = default;
ambiguous_local_time::~ambiguous_local_time() = default;

} // namespace chrono
_LIBCPP_END_EXPLICIT_ABI_ANNOTATIONS
_LIBCPP_END_NAMESPACE_STD
