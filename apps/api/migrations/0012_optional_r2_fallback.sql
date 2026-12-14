-- Small durable object storage when the optional MEDIA/R2 binding is absent.
-- Chunks stay well below D1's 2 MB row/BLOB limit; existing authorization uses media_objects.
CREATE TABLE media_fallback_objects (
 object_key TEXT PRIMARY KEY,
 content_type TEXT NOT NULL,
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 5000000),
 visibility TEXT NOT NULL CHECK(visibility IN ('PUBLIC','PRIVATE')),
 created_at INTEGER NOT NULL
);
CREATE TABLE media_fallback_chunks (
 object_key TEXT NOT NULL REFERENCES media_fallback_objects(object_key) ON DELETE CASCADE,
 sequence INTEGER NOT NULL CHECK(sequence>=0),
 bytes BLOB NOT NULL CHECK(length(bytes) BETWEEN 1 AND 262144),
 PRIMARY KEY(object_key,sequence)
);
