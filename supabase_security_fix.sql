-- 1. Enable Row Level Security (RLS) on the profiles table
-- This prevents anonymous access unless a policy specifically allows it.
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- 2. Create a policy for users to View their OWN profile
-- This ensures a user can only 'SELECT' rows where the 'id' matches their logged-in User ID.
CREATE POLICY "Users can view own profile" 
ON profiles 
FOR SELECT 
USING (auth.uid() = id);

-- 3. Create a policy for users to Insert/Update their OWN profile
-- This allows users to create their profile or update it, but ONLY for their own User ID.
-- The 'WITH CHECK' clause ensures they can't insert a row with someone else's ID.
CREATE POLICY "Users can insert/update own profile" 
ON profiles 
FOR ALL 
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- (Optional) If you want a public leaderboard later:
-- You would add a separate policy like:
-- CREATE POLICY "Public profiles are viewable by everyone" ON profiles FOR SELECT USING (true);
-- But for now, let's keep it strictly private to the user.
