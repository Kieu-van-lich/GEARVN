using Gearvn.Core.Interfaces;

namespace Gearvn.Infrastructure.Services.Catalog;

public class MemoryCatalogCacheInvalidator : ICatalogCacheInvalidator
{
    private int _version = 1;

    public int Version => Volatile.Read(ref _version);

    public void Invalidate()
    {
        Interlocked.Increment(ref _version);
    }
}
